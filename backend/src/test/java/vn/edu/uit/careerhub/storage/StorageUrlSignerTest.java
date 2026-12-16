package vn.edu.uit.careerhub.storage;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;

import org.junit.jupiter.api.Test;

import vn.edu.uit.careerhub.storage.StorageUrlSigner.Operation;

class StorageUrlSignerTest {
    private final StorageUrlSigner signer = new StorageUrlSigner("test-secret-with-at-least-32-characters");
    private final Instant now = Instant.parse("2026-12-16T03:00:00Z");
    private final long exp = now.getEpochSecond() + 600;
    private final String key = "students/1/cv/2.pdf";

    @Test
    void acceptsTheLinkItSigned() {
        String sig = signer.sign(Operation.PUT, key, exp, "application/pdf");
        assertThat(signer.valid(Operation.PUT, key, exp, "application/pdf", sig, now)).isTrue();
    }

    @Test
    void refusesAnyChangedPart() {
        String sig = signer.sign(Operation.PUT, key, exp, "application/pdf");
        assertThat(signer.valid(Operation.GET, key, exp, "application/pdf", sig, now)).isFalse();
        assertThat(signer.valid(Operation.PUT, "students/9/cv/2.pdf", exp, "application/pdf", sig, now)).isFalse();
        assertThat(signer.valid(Operation.PUT, key, exp + 1, "application/pdf", sig, now)).isFalse();
        assertThat(signer.valid(Operation.PUT, key, exp, "text/html", sig, now)).isFalse();
        assertThat(signer.valid(Operation.PUT, key, exp, "application/pdf", sig + "x", now)).isFalse();
        assertThat(signer.valid(Operation.PUT, key, exp, "application/pdf", null, now)).isFalse();
    }

    @Test
    void refusesExpiredLinks() {
        String sig = signer.sign(Operation.GET, key, exp, "CV.pdf");
        assertThat(signer.valid(Operation.GET, key, exp, "CV.pdf", sig, now.plusSeconds(601))).isFalse();
    }

    @Test
    void anotherSecretSignsDifferently() {
        StorageUrlSigner other = new StorageUrlSigner("another-secret-with-at-least-32-characters");
        String sig = other.sign(Operation.GET, key, exp, "CV.pdf");
        assertThat(signer.valid(Operation.GET, key, exp, "CV.pdf", sig, now)).isFalse();
    }
}
