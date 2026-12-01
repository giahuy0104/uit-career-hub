package vn.edu.uit.careerhub.ml;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.io.InputStream;
import java.util.List;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

/** Replays ml/train_forecast.py: the bundled model gives Python's probabilities, and the features are counted alike. */
class PlacementForecastParityTest {
    private final ObjectMapper mapper = new ObjectMapper();

    @Test void modelMatchesPython() throws Exception {
        MlModel model = new MlModels(mapper, true).placementForecast().orElseThrow();
        JsonNode file;
        try (InputStream input = new ClassPathResource("ml/placement-forecast-cases.json").getInputStream()) { file = mapper.readTree(input); }
        assertThat(file.path("cases").size()).isPositive();
        for (JsonNode c : file.path("cases")) {
            double[] x = new double[c.path("features").size()];
            for (int i = 0; i < x.length; i++) x[i] = c.path("features").get(i).asDouble();
            assertThat(model.probability(x)).isCloseTo(c.path("probability").asDouble(), within(1e-9));
        }
    }

    @Test void featuresCountStagesLikeTheSimulation() {
        var applications = List.of(
                new PlacementForecastFeatures.Application(2, false, false, 3.0),   // interview, still open
                new PlacementForecastFeatures.Application(1, true, false, 5.5),    // forwarded, then not suitable
                new PlacementForecastFeatures.Application(0, false, false, 0.5));  // just sent
        double[] x = PlacementForecastFeatures.compute(applications, 20, null, 4, true);
        assertThat(x).containsExactly(3, 2, 2, 1, 0, 1, 3, 5.5, 16, PlacementForecastFeatures.DEFAULT_GPA, 4, 1);
        assertThat(PlacementForecastFeatures.compute(List.of(), 4, 3.5, 0, false)).containsExactly(0, 0, 0, 0, 0, 0, 0, 0, 4, 3.5, 0, 0);
    }

    @Test void moreProgressMeansAHigherChance() {
        MlModel model = new MlModels(mapper, true).placementForecast().orElseThrow();
        double early = model.probability(PlacementForecastFeatures.compute(
                List.of(new PlacementForecastFeatures.Application(0, false, false, 1)), 8, 3.0, 4, true));
        double offer = model.probability(PlacementForecastFeatures.compute(
                List.of(new PlacementForecastFeatures.Application(3, false, false, 4)), 8, 3.0, 4, true));
        assertThat(offer).isGreaterThan(early);
    }
}
