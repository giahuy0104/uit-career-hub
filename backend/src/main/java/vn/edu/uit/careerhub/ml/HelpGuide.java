package vn.edu.uit.careerhub.ml;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/**
 * The help guide (help/huong-dan.md) split at "## " headings, and the retrieval settings chosen by
 * ml/evaluate_help.py (cosine threshold below which the guide is taken not to cover a question, and how many
 * sections go to the model).
 */
@Component
public class HelpGuide {
    static final double DEFAULT_THRESHOLD = 0.6;
    static final int DEFAULT_TOP_K = 3;

    /** One section; the id is stable for a title, so its stored vector is reused until the text changes. */
    public record Section(UUID id, String title, String body) {}

    private final List<Section> sections = new ArrayList<>();
    private final JsonNode meta;

    public HelpGuide(ObjectMapper mapper) {
        try (InputStream input = new ClassPathResource("help/huong-dan.md").getInputStream()) {
            String text = new String(input.readAllBytes(), StandardCharsets.UTF_8).replace("\r\n", "\n");
            for (String part : text.split("(?m)^## ")) {
                if (part.equals(text) || part.isBlank()) continue;
                int line = part.indexOf('\n');
                String title = (line < 0 ? part : part.substring(0, line)).strip();
                String body = line < 0 ? "" : part.substring(line + 1).strip();
                sections.add(new Section(UUID.nameUUIDFromBytes(("help:" + title).getBytes(StandardCharsets.UTF_8)), title, body));
            }
        } catch (Exception error) {
            throw new IllegalStateException("Không đọc được help/huong-dan.md", error);
        }
        JsonNode loaded;
        try (InputStream input = new ClassPathResource("ml/help-model.json").getInputStream()) {
            loaded = mapper.readTree(input);
        } catch (Exception missing) {
            loaded = mapper.createObjectNode();
        }
        meta = loaded;
    }

    public List<Section> sections() { return sections; }

    public double threshold() { return meta.path("threshold").asDouble(DEFAULT_THRESHOLD); }

    public int topK() { return meta.path("topK").asInt(DEFAULT_TOP_K); }

    public String version() { return meta.path("version").asText("default"); }
}
