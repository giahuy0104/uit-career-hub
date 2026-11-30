package vn.edu.uit.careerhub.service;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.entity.JobMatch;
import vn.edu.uit.careerhub.entity.JobPreferences;
import vn.edu.uit.careerhub.entity.NamedRef;
import vn.edu.uit.careerhub.enums.AiFeature;
import vn.edu.uit.careerhub.ml.MlModel;
import vn.edu.uit.careerhub.ml.MlModels;
import vn.edu.uit.careerhub.repository.AiRepository;
import vn.edu.uit.careerhub.repository.JobPreferenceRepository;
import vn.edu.uit.careerhub.repository.JobRepository;
import vn.edu.uit.careerhub.security.AuthPrincipal;

/**
 * PROFILE_TIPS: which skills to add to a profile. For each skill the student lacks but the jobs they look at ask
 * for, the job ranker scores those jobs twice, with and without the skill; the average change is what the skill is
 * worth to this student. A counterfactual on the deployed model, so no new training is needed.
 */
@Service
public class ProfileTipsService {
    static final int INTEREST_DAYS = 90;
    static final int MAX_INTEREST = 30;
    static final int MAX_TIPS = 5;

    private final JobPreferenceRepository preferences;
    private final JobRepository jobs;
    private final MlModels models;
    private final AiRepository aiSettings;

    public ProfileTipsService(JobPreferenceRepository preferences, JobRepository jobs, MlModels models, AiRepository aiSettings) {
        this.preferences = preferences;
        this.jobs = jobs;
        this.models = models;
        this.aiSettings = aiSettings;
    }

    /** A job with its skills read once. */
    record Job(Map<String, Object> raw, List<JobMatchScorer.Skill> skills, Set<UUID> categories, String type) {
        static Job of(Map<String, Object> raw) {
            return new Job(raw, JobMatchScorer.skills(raw), JobMatchScorer.categoryIds(raw), raw.get("opportunityType").toString());
        }
        String title() { return raw.get("title").toString(); }
    }

    public Map<String, Object> tips(AuthPrincipal principal) {
        Map<String, Object> result = new LinkedHashMap<>();
        if (!aiSettings.featureEnabled(AiFeature.PROFILE_TIPS)) {
            result.put("available", false);
            result.put("message", "Nhà trường đang tắt chức năng gợi ý hoàn thiện hồ sơ.");
            return result;
        }
        UUID studentId = principal.studentProfileId();
        JobPreferences student = preferences.find(studentId);
        List<Job> interest = jobs.interestJobIds(studentId, INTEREST_DAYS, MAX_INTEREST).stream()
                .map(jobs::findById).flatMap(Optional::stream).map(Job::of).toList();
        List<Job> open = jobs.recruitingNotAppliedBy(studentId).stream().map(Job::of).toList();
        String basedOn = "INTEREST";
        if (interest.isEmpty()) {
            // Nothing viewed yet: open jobs in the student's categories, or all open jobs.
            Set<UUID> wanted = student.categories().stream().map(NamedRef::id).collect(Collectors.toSet());
            List<Job> inCategories = open.stream().filter(job -> job.categories().stream().anyMatch(wanted::contains)).toList();
            interest = inCategories.isEmpty() ? open : inCategories;
            basedOn = inCategories.isEmpty() ? "OPEN_JOBS" : "CATEGORIES";
        }

        Set<UUID> owned = student.skills().stream().map(NamedRef::id).collect(Collectors.toSet());
        Map<UUID, String> names = new HashMap<>();
        Map<UUID, Integer> asked = new HashMap<>();
        Map<UUID, List<String>> examples = new HashMap<>();
        for (Job job : interest) for (JobMatchScorer.Skill skill : job.skills()) {
            if (owned.contains(skill.id())) continue;
            names.put(skill.id(), skill.name());
            asked.merge(skill.id(), 1, Integer::sum);
            List<String> titles = examples.computeIfAbsent(skill.id(), id -> new ArrayList<>());
            if (titles.size() < 2 && !titles.contains(job.title())) titles.add(job.title());
        }

        MlModel model = models.jobRanker().orElse(null);
        Scorer scorer = new Scorer(model, jobs.applicationCategories(studentId), model == null ? Map.of() : jobs.companyApplications30d(),
                LocalDate.now(JobRecommendationService.VIETNAM));
        double[] base = interest.stream().mapToDouble(job -> scorer.score(student, job)).toArray();
        long matchedBefore = open.stream().filter(job -> worth(student, job)).count();

        List<Map<String, Object>> tips = new ArrayList<>();
        for (UUID skillId : names.keySet()) {
            JobPreferences withSkill = with(student, new NamedRef(skillId, names.get(skillId)));
            double gain = 0;
            for (int i = 0; i < interest.size(); i++) gain += scorer.score(withSkill, interest.get(i)) - base[i];
            gain = 100 * gain / interest.size();
            long newMatches = open.stream().filter(job -> worth(withSkill, job)).count() - matchedBefore;
            if (gain <= 0.05 && newMatches <= 0) continue;
            Map<String, Object> tip = new LinkedHashMap<>();
            tip.put("skillId", skillId);
            tip.put("name", names.get(skillId));
            tip.put("gainPoints", Math.round(gain * 10) / 10.0);
            tip.put("askedBy", asked.get(skillId));
            tip.put("newMatches", newMatches);
            tip.put("examples", examples.get(skillId));
            tips.add(tip);
        }
        tips.sort(Comparator.comparingDouble((Map<String, Object> tip) -> -((Number) tip.get("gainPoints")).doubleValue())
                .thenComparing(tip -> -((Number) tip.get("newMatches")).longValue()).thenComparing(tip -> tip.get("name").toString()));

        result.put("available", true);
        result.put("method", model == null ? "RULE" : "MODEL");
        result.put("model", model == null ? null : model.describe());
        result.put("basedOn", basedOn);
        result.put("jobsConsidered", interest.size());
        result.put("needsSkills", student.skills().isEmpty());
        result.put("tips", tips.stream().limit(MAX_TIPS).toList());
        return result;
    }

    private static boolean worth(JobPreferences student, Job job) {
        return JobMatchScorer.worthRecommending(JobMatchScorer.score(student, job.skills(), job.categories(), job.type()));
    }

    private static JobPreferences with(JobPreferences student, NamedRef skill) {
        List<NamedRef> skills = new ArrayList<>(student.skills());
        skills.add(skill);
        return new JobPreferences(skills, student.categories(), student.opportunityTypes());
    }

    /** Probability from the ranker, or the rule score / 100 when no model is bundled. */
    private record Scorer(MlModel model, List<Set<String>> history, Map<UUID, Long> popularity, LocalDate today) {
        double score(JobPreferences student, Job job) {
            JobMatch match = JobMatchScorer.score(student, job.skills(), job.categories(), job.type());
            if (model == null) return match.score() / 100.0;
            Set<String> skills = student.skills().stream().map(ref -> ref.id().toString()).collect(Collectors.toSet());
            Set<String> categories = student.categories().stream().map(ref -> ref.id().toString()).collect(Collectors.toSet());
            Set<String> types = student.opportunityTypes().stream().map(Enum::name).collect(Collectors.toSet());
            return model.probability(JobRecommendationService.features(new JobRecommendationService.Ranked(job.raw(), match, null, List.of()),
                    skills, categories, types, history, popularity, today));
        }
    }
}
