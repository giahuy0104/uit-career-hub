package vn.edu.uit.careerhub.service;

import java.util.UUID;

import org.springframework.stereotype.Service;

import vn.edu.uit.careerhub.dto.response.AiSuggestion;
import vn.edu.uit.careerhub.repository.EvaluationRepository;
import vn.edu.uit.careerhub.security.AuthPrincipal;

/** EVALUATION_SUMMARY for UIT: gathers the end-of-term questionnaires and hands them to the assistant. */
@Service
public class EvaluationSummaryService {
    private final EvaluationRepository evaluations;
    private final AiAssistantService ai;

    public EvaluationSummaryService(EvaluationRepository evaluations, AiAssistantService ai) {
        this.evaluations = evaluations;
        this.ai = ai;
    }

    public AiSuggestion summarize(AuthPrincipal principal, UUID placementId) {
        return ai.summarizeEvaluations(principal, placementId, evaluations.list(placementId));
    }
}
