package vn.edu.uit.careerhub.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import vn.edu.uit.careerhub.config.AiProperties;

class FailoverAiClientTest {
    private static final AiPrompt PROMPT = new AiPrompt("s", "u", Map.of());

    private final List<String> calls = new ArrayList<>();

    private AiClient gemini(AiClientException failure) {
        return new AiClient() {
            @Override public String model() { return "gemini-test"; }
            @Override public AiCompletion generate(AiPrompt prompt) {
                calls.add("gemini");
                if (failure != null) throw failure;
                return new AiCompletion("{\"from\":\"gemini\"}", 1, 1);
            }
        };
    }

    private OpenAiCompatibleClient fallback(AiProperties properties) {
        return new OpenAiCompatibleClient(properties, new ObjectMapper()) {
            @Override public AiCompletion generate(AiPrompt prompt) {
                calls.add("fallback");
                return new AiCompletion("{\"from\":\"fallback\"}", 1, 1, "llama-test");
            }
        };
    }

    private static AiProperties props(String geminiKey, String fallbackKey) {
        return new AiProperties(geminiKey, "gemini-test", "https://x", 5, 30,
                new AiProperties.Fallback(fallbackKey, "llama-test", "https://y"));
    }

    @Test void usesGeminiWhenItWorks() {
        AiProperties p = props("g", "f");
        AiCompletion result = new FailoverAiClient(p, gemini(null), fallback(p)).generate(PROMPT);

        assertThat(result.text()).contains("gemini");
        assertThat(calls).containsExactly("gemini");
    }

    @Test void fallsBackWhenGeminiIsRateLimited() {
        AiProperties p = props("g", "f");
        AiCompletion result = new FailoverAiClient(p,
                gemini(new AiClientException("PROVIDER_RATE_LIMITED", "quota")), fallback(p)).generate(PROMPT);

        assertThat(result.text()).contains("fallback");
        assertThat(result.model()).isEqualTo("llama-test");
        assertThat(calls).containsExactly("gemini", "fallback");
    }

    @Test void fallsBackOnOverloadAndTimeout() {
        AiProperties p = props("g", "f");
        new FailoverAiClient(p, gemini(new AiClientException("HTTP_503", "busy")), fallback(p)).generate(PROMPT);
        new FailoverAiClient(p, gemini(new AiClientException("TIMEOUT", "slow")), fallback(p)).generate(PROMPT);

        assertThat(calls).containsExactly("gemini", "fallback", "gemini", "fallback");
    }

    @Test void doesNotFallBackOnBlockedContent() {
        AiProperties p = props("g", "f");
        FailoverAiClient client = new FailoverAiClient(p, gemini(new AiClientException("BLOCKED", "no")), fallback(p));

        assertThatThrownBy(() -> client.generate(PROMPT)).isInstanceOf(AiClientException.class);
        assertThat(calls).containsExactly("gemini");
    }

    @Test void rethrowsWhenNoFallbackIsConfigured() {
        AiProperties p = props("g", "");
        FailoverAiClient client = new FailoverAiClient(p,
                gemini(new AiClientException("PROVIDER_RATE_LIMITED", "quota")), fallback(p));

        assertThatThrownBy(() -> client.generate(PROMPT))
                .isInstanceOfSatisfying(AiClientException.class, e -> assertThat(e.code()).isEqualTo("PROVIDER_RATE_LIMITED"));
        assertThat(calls).containsExactly("gemini");
    }

    @Test void onlyFallbackConfiguredSkipsGemini() {
        AiProperties p = props("", "f");
        FailoverAiClient client = new FailoverAiClient(p, gemini(null), fallback(p));

        assertThat(client.model()).isEqualTo("llama-test");
        assertThat(client.generate(PROMPT).text()).contains("fallback");
        assertThat(calls).containsExactly("fallback");
        assertThat(p.generationConfigured()).isTrue();
        assertThat(p.configured()).isFalse();
    }
}
