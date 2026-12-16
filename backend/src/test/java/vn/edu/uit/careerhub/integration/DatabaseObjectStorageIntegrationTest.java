package vn.edu.uit.careerhub.integration;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import vn.edu.uit.careerhub.database.DatabaseTasks;
import vn.edu.uit.careerhub.storage.DatabaseObjectStorage;
import vn.edu.uit.careerhub.storage.ObjectStorage;

/** Files kept in Postgres when R2 is off: signed upload, checks, prefix read and signed download, with real SQL. */
@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "DATABASE_URL_TEST", matches = ".+")
class DatabaseObjectStorageIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired DatabaseTasks tasks;
    @Autowired ObjectStorage storage;

    @DynamicPropertySource
    static void useDedicatedTestDatabase(DynamicPropertyRegistry registry) {
        String url = System.getenv("DATABASE_URL_TEST");
        RealDatabaseIntegrationTest.assertSafeTestDatabase(url);
        registry.add("app.database.url", () -> url);
        registry.add("app.database.direct-url", () -> "");
        registry.add("app.environment", () -> "test");
        registry.add("app.email.enabled", () -> "false");
        registry.add("app.storage.enabled", () -> "false");
    }

    @BeforeEach
    void migrate() { tasks.migrate(); }

    @Test
    void uploadsChecksReadsAndDownloadsThroughSignedLinks() throws Exception {
        assertThat(storage).isInstanceOf(DatabaseObjectStorage.class);
        String key = "students/it/cv/" + java.util.UUID.randomUUID() + ".pdf";
        byte[] pdf = "%PDF-1.7 Nguyễn Văn A, Java, Spring Boot".getBytes(StandardCharsets.UTF_8);

        String upload = storage.createUploadUrl(key, "application/pdf", 600);
        assertThat(upload).startsWith("/api/v1/storage/objects?");
        assertThat(put(upload.replace("sig=", "sig=x"), "application/pdf", pdf).getStatus()).isEqualTo(403);
        assertThat(put(upload, "text/html", pdf).getStatus()).isEqualTo(415);
        assertThat(put(upload, "application/pdf", new byte[(int) DatabaseObjectStorage.MAX_BYTES + 1]).getStatus()).isEqualTo(413);
        assertThat(storage.headObject(key)).isNull();
        assertThat(put(upload, "application/pdf", pdf).getStatus()).isEqualTo(200);

        ObjectStorage.Metadata metadata = storage.headObject(key);
        assertThat(metadata.contentLength()).isEqualTo(pdf.length);
        assertThat(metadata.contentType()).isEqualTo("application/pdf");
        assertThat(new String(storage.readObjectPrefix(key, 8), StandardCharsets.UTF_8)).isEqualTo("%PDF-1.7");
        assertThat(storage.readObjectPrefix(key, 10_000)).isEqualTo(pdf);

        String download = storage.createDownloadUrl(key, "CV Nguyễn Văn A.pdf", 300);
        MockHttpServletResponse file = get(download);
        assertThat(file.getStatus()).isEqualTo(200);
        assertThat(file.getContentAsByteArray()).isEqualTo(pdf);
        assertThat(file.getHeader("Content-Disposition")).startsWith("attachment;").contains("filename*=UTF-8''CV%20Nguy");
        assertThat(get(download.replace("name=CV", "name=Other")).getStatus()).isEqualTo(403);
        assertThat(get(upload).getStatus())
                .as("an upload link cannot download").isEqualTo(403);

        storage.deleteObject(key);
        assertThat(storage.headObject(key)).isNull();
        assertThat(get(download).getStatus()).isEqualTo(404);
    }

    private MockHttpServletResponse get(String url) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.get(java.net.URI.create(url))).andReturn().getResponse();
    }

    private MockHttpServletResponse put(String url, String type, byte[] body) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.put(java.net.URI.create(url)).contentType(type).content(body)).andReturn().getResponse();
    }
}
