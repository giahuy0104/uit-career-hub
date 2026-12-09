package vn.edu.uit.careerhub.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.enums.AiFeature;
import vn.edu.uit.careerhub.ml.MlModel;
import vn.edu.uit.careerhub.ml.MlModels;
import vn.edu.uit.careerhub.ml.StalledApplicationFeatures;
import vn.edu.uit.careerhub.repository.AiRepository;
import vn.edu.uit.careerhub.repository.StalledApplicationRepository;
import vn.edu.uit.careerhub.repository.StalledApplicationRepository.WaitingApplication;

/**
 * STALLED_APPLICATIONS for UIT: chance that an application waiting on the company is still not decided 14 days from
 * now (model trained in ml/train_stalled.py). It only orders who UIT reminds first; it never changes an application.
 */
@Service
public class StalledApplicationService {
    static final int SHOWN = 30;

    private final StalledApplicationRepository repository;
    private final MlModels models;
    private final AiRepository aiSettings;

    public StalledApplicationService(StalledApplicationRepository repository, MlModels models, AiRepository aiSettings) {
        this.repository = repository;
        this.models = models;
        this.aiSettings = aiSettings;
    }

    public Map<String, Object> assess() {
        Map<String, Object> result = new LinkedHashMap<>();
        MlModel model = models.stalledApplications().filter(m -> aiSettings.featureEnabled(AiFeature.STALLED_APPLICATIONS)).orElse(null);
        result.put("available", model != null);
        result.put("model", model == null ? null : model.describe());
        if (model == null) {
            result.put("items", List.of());
            return result;
        }
        result.put("horizonDays", model.meta().path("horizonDays").asInt(14));
        List<WaitingApplication> waiting = repository.waiting();
        result.put("waiting", waiting.size());
        result.put("items", rank(model, waiting));
        return result;
    }

    static List<Map<String, Object>> rank(MlModel model, List<WaitingApplication> waiting) {
        double high = model.meta().path("thresholds").path("high").asDouble(0.75);
        double medium = model.meta().path("thresholds").path("medium").asDouble(0.5);
        List<Map<String, Object>> items = new ArrayList<>();
        for (WaitingApplication application : waiting) {
            double[] x = StalledApplicationFeatures.compute(application.waiting());
            double probability = model.probability(x);
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("applicationId", application.applicationId());
            item.put("studentName", application.studentName());
            item.put("studentCode", application.studentCode());
            item.put("companyId", application.companyId());
            item.put("company", application.company());
            item.put("jobTitle", application.jobTitle());
            item.put("status", application.status());
            item.put("daysWaiting", (int) Math.floor(x[0]));
            item.put("probability", probability);
            item.put("level", probability >= high ? "HIGH" : probability >= medium ? "MEDIUM" : "LOW");
            item.put("factors", model.topFactors(x, 3));
            items.add(item);
        }
        items.sort(Comparator.comparingDouble((Map<String, Object> item) -> -(double) item.get("probability")));
        return items.size() > SHOWN ? items.subList(0, SHOWN) : items;
    }
}
