package vn.edu.uit.careerhub.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.ConstructorBinding;

/**
 * AI settings. Gemini is the primary provider and the only one for embeddings; {@code fallback} is an optional
 * OpenAI-compatible chat provider (Groq, OpenRouter, Cerebras...) used for text generation when Gemini fails.
 */
@ConfigurationProperties(prefix = "app.ai")
public record AiProperties(
        String apiKey,
        String model,
        String baseUrl,
        int timeoutSeconds,
        int dailyLimitPerUser,
        Fallback fallback) {

    @ConstructorBinding
    public AiProperties {
        if (fallback == null) fallback = new Fallback(null, null, null);
    }

    public AiProperties(String apiKey, String model, String baseUrl, int timeoutSeconds, int dailyLimitPerUser) {
        this(apiKey, model, baseUrl, timeoutSeconds, dailyLimitPerUser, null);
    }

    /** Gemini key present: needed for embeddings (search, duplicates, help assistant retrieval). */
    public boolean configured() {
        return apiKey != null && !apiKey.isBlank();
    }

    /** At least one provider can generate text. */
    public boolean generationConfigured() {
        return configured() || fallback.configured();
    }

    public record Fallback(String apiKey, String model, String baseUrl) {
        public boolean configured() {
            return apiKey != null && !apiKey.isBlank() && model != null && !model.isBlank()
                    && baseUrl != null && !baseUrl.isBlank();
        }
    }
}
