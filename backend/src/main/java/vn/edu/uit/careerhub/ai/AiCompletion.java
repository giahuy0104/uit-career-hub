package vn.edu.uit.careerhub.ai;

/**
 * Model answer plus token usage (null when the provider does not report it). {@code model} names the model that
 * actually answered when it differs from {@link AiClient#model()} (e.g. the fallback provider), otherwise null.
 */
public record AiCompletion(String text, Integer promptTokens, Integer outputTokens, String model) {
    public AiCompletion(String text, Integer promptTokens, Integer outputTokens) {
        this(text, promptTokens, outputTokens, null);
    }
}
