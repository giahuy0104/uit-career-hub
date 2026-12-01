package vn.edu.uit.careerhub.ml;

import java.io.InputStream;
import java.text.Normalizer;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/**
 * Document type from the text of a PDF: multinomial logistic regression on binary word features, trained by
 * ml/train_documents.py. Words are lower-cased \w+ tokens of the NFC text, as in the training script.
 */
@Component
public class DocumentClassifier {
    private final boolean available;
    private final List<String> classes;
    private final Map<String, Integer> vocabulary = new HashMap<>();
    private final double[][] coef;
    private final double[] intercept;
    private final JsonNode meta;

    public DocumentClassifier(ObjectMapper mapper) {
        JsonNode loaded;
        try (InputStream input = new ClassPathResource("ml/document-classifier.json").getInputStream()) {
            loaded = mapper.readTree(input);
        } catch (Exception missing) {
            loaded = mapper.createObjectNode();
        }
        meta = loaded;
        available = loaded.has("coef");
        classes = new java.util.ArrayList<>();
        loaded.path("classes").forEach(node -> classes.add(node.asText()));
        JsonNode words = loaded.path("vocabulary");
        for (int i = 0; i < words.size(); i++) vocabulary.put(words.get(i).asText(), i);
        JsonNode weights = loaded.path("coef");
        coef = new double[weights.size()][];
        for (int c = 0; c < weights.size(); c++) {
            coef[c] = new double[weights.get(c).size()];
            for (int j = 0; j < coef[c].length; j++) coef[c][j] = weights.get(c).get(j).asDouble();
        }
        JsonNode bias = loaded.path("intercept");
        intercept = new double[bias.size()];
        for (int c = 0; c < intercept.length; c++) intercept[c] = bias.get(c).asDouble();
    }

    public boolean available() { return available; }

    public String version() { return meta.path("version").asText(); }

    public JsonNode test() { return meta.path("test"); }

    /** Probability of each class, in the model's class order (softmax of the linear scores). */
    public Map<String, Double> probabilities(String text) {
        Set<Integer> present = new HashSet<>();
        for (String token : InternshipRiskFeatures.tokens(Normalizer.normalize(text, Normalizer.Form.NFC))) {
            Integer index = vocabulary.get(token);
            if (index != null) present.add(index);
        }
        double[] scores = new double[classes.size()];
        double max = Double.NEGATIVE_INFINITY;
        for (int c = 0; c < scores.length; c++) {
            double score = intercept[c];
            for (int index : present) score += coef[c][index];
            scores[c] = score;
            max = Math.max(max, score);
        }
        double total = 0;
        for (int c = 0; c < scores.length; c++) {
            scores[c] = Math.exp(scores[c] - max);
            total += scores[c];
        }
        Map<String, Double> result = new LinkedHashMap<>();
        for (int c = 0; c < scores.length; c++) result.put(classes.get(c), scores[c] / total);
        return result;
    }
}
