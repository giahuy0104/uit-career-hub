package vn.edu.uit.careerhub.ml;

import java.io.InputStream;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/**
 * Cosine threshold above which two job posts are the same job reposted. Chosen by ml/calibrate_duplicates.py on
 * Gemini-written reposts (best F1 on the validation half); the file also carries the test-half metrics.
 */
@Component
public class DuplicateModel {
    /** Used only if the file is missing; the calibrated value replaces it. */
    static final double DEFAULT_THRESHOLD = 0.9;

    private final JsonNode meta;

    public DuplicateModel(ObjectMapper mapper) {
        JsonNode loaded;
        try (InputStream input = new ClassPathResource("ml/duplicate-model.json").getInputStream()) {
            loaded = mapper.readTree(input);
        } catch (Exception missing) {
            loaded = mapper.createObjectNode();
        }
        this.meta = loaded;
    }

    public double threshold() { return meta.path("threshold").asDouble(DEFAULT_THRESHOLD); }

    public String version() { return meta.path("version").asText("default"); }

    public JsonNode test() { return meta.path("test"); }
}
