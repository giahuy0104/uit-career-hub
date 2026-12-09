package vn.edu.uit.careerhub.ml;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.io.InputStream;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

class StalledApplicationsParityTest {
    private final ObjectMapper mapper = new ObjectMapper();

    private static StalledApplicationFeatures.Waiting waiting(double days, Double lastAction) {
        return new StalledApplicationFeatures.Waiting(days, false, 3, 10, 9, 4.0, 1, lastAction, 20, 2);
    }

    @Test void modelMatchesPython() throws Exception {
        MlModel model = new MlModels(mapper, true).stalledApplications().orElseThrow();
        JsonNode file;
        try (InputStream input = new ClassPathResource("ml/stalled-applications-cases.json").getInputStream()) { file = mapper.readTree(input); }
        assertThat(file.path("cases").size()).isPositive();
        for (JsonNode c : file.path("cases")) {
            double[] x = new double[c.path("features").size()];
            for (int i = 0; i < x.length; i++) x[i] = c.path("features").get(i).asDouble();
            assertThat(model.probability(x)).isCloseTo(c.path("probability").asDouble(), within(1e-9));
        }
    }

    @Test void featuresFallBackToDefaultsForCompaniesWithLittleHistory() {
        double[] x = StalledApplicationFeatures.compute(new StalledApplicationFeatures.Waiting(5.5, true, 0, 2, 1, 30.0, 2, null, 400, 0));
        assertThat(x).containsExactly(5.5, 1, 1, 2, StalledApplicationFeatures.DEFAULT_MEDIAN, StalledApplicationFeatures.DEFAULT_SLOW,
                StalledApplicationFeatures.NO_ACTION_DAYS, 90, 1);
        assertThat(StalledApplicationFeatures.compute(waiting(3, 2.0))).containsExactly(3, 0, 3, 10, 4.0, 0.1, 2.0, 20, 2);
    }

    /**
     * A longer wait raises the chance. A company that usually answers in days but has been silent for 25 is more
     * likely to have forgotten the application than one that always takes weeks: the model learned this from the
     * simulation, and the test pins it so a retrain that loses it is noticed.
     */
    @Test void longerWaitRaisesTheChanceMostForUsuallyFastCompanies() {
        MlModel model = new MlModels(mapper, true).stalledApplications().orElseThrow();
        double fresh = model.probability(StalledApplicationFeatures.compute(waiting(1, 1.0)));
        double old = model.probability(StalledApplicationFeatures.compute(waiting(25, 1.0)));
        double slow = model.probability(StalledApplicationFeatures.compute(
                new StalledApplicationFeatures.Waiting(25, false, 3, 10, 5, 20.0, 8, 1.0, 20, 2)));
        assertThat(old).isGreaterThan(fresh);
        assertThat(old).isGreaterThan(slow);
    }
}
