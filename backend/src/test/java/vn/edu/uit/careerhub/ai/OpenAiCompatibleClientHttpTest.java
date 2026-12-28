package vn.edu.uit.careerhub.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicReference;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import vn.edu.uit.careerhub.config.AiProperties;

/** Local stub standing in for Groq/OpenRouter, so the HTTP path is covered without a key or network. */
class OpenAiCompatibleClientHttpTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final AtomicReference<String> lastBody = new AtomicReference<>();
    private final AtomicReference<String> lastPath = new AtomicReference<>();
    private final List<String> authSeen = new CopyOnWriteArrayList<>();
    private volatile int status = 200;
    private volatile String spentKey = null;
    private volatile String reply = "";
    private HttpServer server;
    private String base;

    @BeforeEach void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            lastPath.set(exchange.getRequestURI().getPath());
            lastBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            String auth = exchange.getRequestHeaders().getFirst("Authorization");
            authSeen.add(auth);
            byte[] bytes = reply.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            int code = auth.equals("Bearer " + spentKey) ? 429 : status;
            exchange.sendResponseHeaders(code, bytes.length == 0 ? -1 : bytes.length);
            if (bytes.length > 0) exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
        base = "http://127.0.0.1:" + server.getAddress().getPort() + "/openai/v1/";
    }

    @AfterEach void stop() { server.stop(0); }

    private OpenAiCompatibleClient client(String keys) {
        return new OpenAiCompatibleClient(new AiProperties("", "gemini-test", "https://x", 5, 30,
                new AiProperties.Fallback(keys, "llama-test", base)), mapper);
    }

    @Test void postsChatCompletionInJsonModeWithSchemaInSystemPrompt() throws Exception {
        reply = """
                {"choices":[{"message":{"role":"assistant","content":"{\\"overall\\":\\"ok\\"}"},"finish_reason":"stop"}],
                 "usage":{"prompt_tokens":12,"completion_tokens":4}}
                """;

        AiCompletion completion = client("secret").generate(new AiPrompt("sys", "user", Map.of("type", "OBJECT")));

        assertThat(lastPath.get()).isEqualTo("/openai/v1/chat/completions");
        assertThat(authSeen).containsExactly("Bearer secret");
        JsonNode body = mapper.readTree(lastBody.get());
        assertThat(body.path("model").asText()).isEqualTo("llama-test");
        assertThat(body.path("response_format").path("type").asText()).isEqualTo("json_object");
        assertThat(body.path("messages").path(0).path("content").asText()).startsWith("sys").contains("\"OBJECT\"");
        assertThat(body.path("messages").path(1).path("content").asText()).isEqualTo("user");
        assertThat(completion).isEqualTo(new AiCompletion("{\"overall\":\"ok\"}", 12, 4, "llama-test"));
    }

    @Test void stripsMarkdownFences() {
        reply = """
                {"choices":[{"message":{"content":"```json\\n{\\"a\\":1}\\n```"},"finish_reason":"stop"}]}
                """;

        assertThat(client("k").generate(new AiPrompt("s", "u", Map.of())).text()).isEqualTo("{\"a\":1}");
    }

    @Test void rotatesToTheNextKeyWhenOneIsRateLimited() {
        reply = "{\"choices\":[{\"message\":{\"content\":\"{}\"}}]}";
        spentKey = "k1";

        client("k1,k2").generate(new AiPrompt("s", "u", Map.of()));

        assertThat(authSeen).containsExactly("Bearer k1", "Bearer k2");
    }

    @Test void mapsFailures() {
        status = 429;
        assertThatThrownBy(() -> client("k").generate(new AiPrompt("s", "u", Map.of())))
                .isInstanceOfSatisfying(AiClientException.class, e -> assertThat(e.code()).isEqualTo("PROVIDER_RATE_LIMITED"));

        status = 200;
        reply = "{\"choices\":[{\"message\":{\"content\":\"\"},\"finish_reason\":\"length\"}]}";
        assertThatThrownBy(() -> client("k").generate(new AiPrompt("s", "u", Map.of())))
                .isInstanceOfSatisfying(AiClientException.class, e -> assertThat(e.code()).isEqualTo("EMPTY_LENGTH"));
    }

    @Test void badRequestDoesNotRotateKeys() {
        status = 400;

        assertThatThrownBy(() -> client("k1,k2").generate(new AiPrompt("s", "u", Map.of())))
                .isInstanceOfSatisfying(AiClientException.class, e -> assertThat(e.code()).isEqualTo("BAD_REQUEST"));
        assertThat(authSeen).containsExactly("Bearer k1");
    }

    @Test void notConfiguredWithoutKey() {
        assertThat(client("").configured()).isFalse();
        assertThatThrownBy(() -> client("").generate(new AiPrompt("s", "u", Map.of())))
                .isInstanceOfSatisfying(AiClientException.class, e -> assertThat(e.code()).isEqualTo("NOT_CONFIGURED"));
    }
}
