package vn.edu.uit.careerhub.ai;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

import vn.edu.uit.careerhub.config.AiProperties;

/**
 * Any provider exposing the OpenAI {@code /chat/completions} API (Groq, OpenRouter, Cerebras, Mistral...).
 * JSON mode is requested and the schema is written into the system prompt, since not every provider supports
 * strict {@code json_schema} output.
 */
@Component
public class OpenAiCompatibleClient implements AiClient {
    private final AiProperties properties;
    private final ObjectMapper mapper;
    private final GeminiKeyRing keys;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public OpenAiCompatibleClient(AiProperties properties, ObjectMapper mapper) {
        this.properties = properties;
        this.mapper = mapper;
        this.keys = new GeminiKeyRing(GeminiKeyRing.parse(properties.fallback().apiKey()));
    }

    public boolean configured() { return properties.fallback().configured(); }

    @Override
    public String model() { return properties.fallback().model(); }

    @Override
    public AiCompletion generate(AiPrompt prompt) {
        if (!configured()) throw new AiClientException("NOT_CONFIGURED", "Chưa cấu hình AI dự phòng.");
        String body = requestBody(prompt);
        Duration timeout = Duration.ofSeconds(Math.max(5, properties.timeoutSeconds()));
        return keys.call(key -> send(body, key, timeout));
    }

    private AiCompletion send(String body, String key, Duration timeout) {
        String base = properties.fallback().baseUrl().replaceAll("/+$", "");
        HttpRequest request = HttpRequest.newBuilder(URI.create(base + "/chat/completions"))
                .timeout(timeout)
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + key)
                .POST(HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8))
                .build();
        HttpResponse<String> response;
        try {
            response = client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        } catch (HttpTimeoutException error) {
            throw new AiClientException("TIMEOUT", "AI dự phòng phản hồi quá thời gian chờ.", error);
        } catch (IOException error) {
            throw new AiClientException("NETWORK", "Không kết nối được AI dự phòng.", error);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new AiClientException("INTERRUPTED", "Yêu cầu AI bị gián đoạn.", error);
        }
        int status = response.statusCode();
        if (status == 429) throw new AiClientException("PROVIDER_RATE_LIMITED", "AI dự phòng đang giới hạn số lần gọi.");
        // OpenAI-style APIs answer 401 for a bad key; 400 is about the request (e.g. Groq json_validate_failed),
        // so it gets its own code and the key ring does not burn the other keys on it.
        if (status == 400) throw new AiClientException("BAD_REQUEST", "AI dự phòng không xử lý được yêu cầu.");
        if (status < 200 || status >= 300) {
            throw new AiClientException("HTTP_" + status, "AI dự phòng trả về HTTP " + status + ".");
        }
        return parse(response.body());
    }

    String requestBody(AiPrompt prompt) {
        String schema;
        try {
            schema = mapper.writeValueAsString(prompt.responseSchema());
        } catch (IOException error) {
            throw new AiClientException("SERIALIZE", "Không tạo được yêu cầu AI.", error);
        }
        String system = prompt.system()
                + "\n\nChỉ trả lời bằng đúng một object JSON hợp lệ, không kèm giải thích hay markdown, theo JSON schema sau:\n"
                + schema;
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model());
        body.put("temperature", 0.2);
        body.put("response_format", Map.of("type", "json_object"));
        body.put("messages", List.of(
                Map.of("role", "system", "content", system),
                Map.of("role", "user", "content", prompt.user())));
        try {
            return mapper.writeValueAsString(body);
        } catch (IOException error) {
            throw new AiClientException("SERIALIZE", "Không tạo được yêu cầu AI.", error);
        }
    }

    /** Package-private for tests. */
    AiCompletion parse(String body) {
        JsonNode root;
        try {
            root = mapper.readTree(body);
        } catch (IOException error) {
            throw new AiClientException("INVALID_RESPONSE", "Phản hồi AI dự phòng không phải JSON.", error);
        }
        JsonNode choice = root.path("choices").path(0);
        String text = stripFences(choice.path("message").path("content").asText(""));
        if (text.isBlank()) {
            String reason = choice.path("finish_reason").asText("EMPTY").toUpperCase(java.util.Locale.ROOT);
            throw new AiClientException("EMPTY_" + reason, "AI dự phòng không trả về nội dung.");
        }
        JsonNode usage = root.path("usage");
        return new AiCompletion(text, intOrNull(usage, "prompt_tokens"), intOrNull(usage, "completion_tokens"), model());
    }

    /** Some models wrap JSON in ```json fences even in JSON mode. */
    static String stripFences(String text) {
        String trimmed = text.strip();
        if (!trimmed.startsWith("```")) return trimmed;
        int firstLine = trimmed.indexOf('\n');
        int end = trimmed.lastIndexOf("```");
        if (firstLine < 0 || end <= firstLine) return trimmed;
        return trimmed.substring(firstLine + 1, end).strip();
    }

    private static Integer intOrNull(JsonNode node, String field) {
        return node.hasNonNull(field) ? node.get(field).asInt() : null;
    }
}
