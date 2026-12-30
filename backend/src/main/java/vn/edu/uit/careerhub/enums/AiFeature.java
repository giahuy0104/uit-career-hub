package vn.edu.uit.careerhub.enums;

/** Every AI capability in the system. LLM / EMBEDDING ones call Gemini; MODEL ones run a trained model in the backend. */
public enum AiFeature {
    /** AI1: feedback on a student's plan draft before submission. */
    PLAN_REVIEW(Kind.LLM),
    /** AI2: summary of submitted weekly logs for company and UIT reviewers. */
    WEEKLY_LOG_SUMMARY(Kind.LLM),
    /** AI3: explanation of the jobs the system ranked for a student. */
    JOB_MATCH(Kind.LLM),
    /** Learned ranking of recommended jobs (falls back to the formula when off). */
    JOB_RANKER(Kind.MODEL),
    /** Early warning for internships at risk. */
    INTERNSHIP_RISK(Kind.MODEL),
    /** Suggested skills and categories while a company writes a job post (embeddings + trained scorer). */
    SKILL_SUGGEST(Kind.EMBEDDING),
    /** Students search jobs by meaning (embeddings mixed with keywords). */
    SEMANTIC_SEARCH(Kind.EMBEDDING),
    /** Applicants of a job ordered for the company by the job ranker read the other way round. */
    APPLICANT_RANKER(Kind.MODEL),
    /** Rule checks plus a Gemini reading of a job post, for UIT reviewers. */
    JOB_MODERATION(Kind.LLM),
    /** Profile and CV checks before UIT forwards an application; the CV is read on the server only. */
    PROFILE_REVIEW(Kind.RULES),
    /** Skills worth adding to a student's profile, measured with the job ranker on the jobs they look at. */
    PROFILE_TIPS(Kind.MODEL),
    /** End-of-term summary for UIT from the evaluations and weekly logs of a finished internship. */
    EVALUATION_SUMMARY(Kind.LLM),
    /** Posts that look like the same job reposted (any company), by embedding similarity. */
    DUPLICATE_JOBS(Kind.EMBEDDING),
    /** Feedback on a weekly log draft before the student submits it. */
    LOG_FEEDBACK(Kind.LLM),
    /** Type of an uploaded document predicted from its text on the server, before UIT verifies it. */
    DOCUMENT_CHECK(Kind.MODEL),
    /** Free interview times that avoid the student's and the company's booked interviews. */
    INTERVIEW_SLOTS(Kind.RULES),
    /** Expected number of students placed by the end of term, from where their applications stand. */
    PLACEMENT_FORECAST(Kind.MODEL),
    /** Answers about using the system, only from the help guide (embedding retrieval + Gemini). */
    HELP_ASSISTANT(Kind.LLM),
    /** Short written reading of the application report (totals, faculties, companies) for UIT. */
    REPORT_NARRATIVE(Kind.LLM),
    /** Skills recent job posts ask for more often than students list them, per faculty / cohort (statistics). */
    SKILL_GAP(Kind.RULES),
    /** Rule checks and a Gemini rewrite of the post in the company's form, before it is sent to UIT. */
    JOB_DRAFT_REVIEW(Kind.LLM),
    /** Interview questions for the company from the job and the applicant's declared skills. */
    INTERVIEW_QUESTIONS(Kind.LLM),
    LOG_SIMILARITY(Kind.RULES),
    SKILL_DUPLICATES(Kind.EMBEDDING),
    REJECTION_NOTE(Kind.LLM),
    STALLED_APPLICATIONS(Kind.MODEL),
    /** Answers about the school for companies and UIT staff, only from pages of uit.edu.vn; other topics are refused. */
    SCHOOL_ASSISTANT(Kind.LLM);

    /** LLM and EMBEDDING call Gemini and can have a per-user daily limit; MODEL and RULES run only in the backend. */
    public enum Kind { LLM, MODEL, EMBEDDING, RULES }

    /** Whether a call reaches Gemini, so a per-user daily limit makes sense. */
    public boolean callsProvider() { return kind == Kind.LLM || kind == Kind.EMBEDDING; }

    private final Kind kind;

    AiFeature(Kind kind) { this.kind = kind; }

    public Kind kind() { return kind; }
}
