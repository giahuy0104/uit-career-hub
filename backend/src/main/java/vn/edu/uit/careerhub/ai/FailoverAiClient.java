package vn.edu.uit.careerhub.ai;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

import vn.edu.uit.careerhub.config.AiProperties;

/**
 * The {@link AiClient} services receive: Gemini first, then the OpenAI-compatible fallback when Gemini is not
 * configured or fails for a provider-side reason (quota, overload, timeout, network, 5xx).
 */
@Primary
@Component
public class FailoverAiClient implements AiClient {
    private static final Logger log = LoggerFactory.getLogger(FailoverAiClient.class);

    private final AiProperties properties;
    private final AiClient primary;
    private final OpenAiCompatibleClient fallback;

    @Autowired
    public FailoverAiClient(AiProperties properties, GeminiAiClient primary, OpenAiCompatibleClient fallback) {
        this(properties, (AiClient) primary, fallback);
    }

    FailoverAiClient(AiProperties properties, AiClient primary, OpenAiCompatibleClient fallback) {
        this.properties = properties;
        this.primary = primary;
        this.fallback = fallback;
    }

    /** Stays the Gemini model when Gemini is set up, so cache keys do not change after a failover. */
    @Override
    public String model() {
        return properties.configured() || !fallback.configured() ? primary.model() : fallback.model();
    }

    @Override
    public AiCompletion generate(AiPrompt prompt) {
        if (!properties.configured()) return fallback.generate(prompt);
        try {
            return primary.generate(prompt);
        } catch (AiClientException error) {
            if (!fallback.configured() || !worthFailover(error)) throw error;
            log.warn("Gemini failed ({}), retrying with fallback model {}", error.code(), fallback.model());
            return fallback.generate(prompt);
        }
    }

    /** A blocked prompt would fail the same way elsewhere; quota, key (Gemini answers 400 for a bad key) and outages would not. */
    static boolean worthFailover(AiClientException error) {
        String code = error.code();
        return switch (code) {
            case "PROVIDER_RATE_LIMITED", "TIMEOUT", "NETWORK", "INVALID_RESPONSE", "HTTP_400", "HTTP_401", "HTTP_403" -> true;
            default -> code.startsWith("HTTP_5") || code.startsWith("EMPTY_");
        };
    }
}
