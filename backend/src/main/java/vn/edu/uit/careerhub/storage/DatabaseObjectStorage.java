package vn.edu.uit.careerhub.storage;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;

import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import vn.edu.uit.careerhub.config.AppProperties;
import vn.edu.uit.careerhub.storage.StorageUrlSigner.Operation;

/**
 * Keeps uploaded PDFs in Postgres when Cloudflare R2 is not configured, so uploads and the features that read CVs
 * work on a free deployment. The browser uploads and downloads through signed links served by
 * {@code StoredObjectController}; the links are relative, so they go through the same origin as the rest of the API.
 */
@Component
@ConditionalOnExpression("!${app.storage.enabled:false} and ${app.storage.database-fallback:true}")
public class DatabaseObjectStorage implements ObjectStorage {
    public static final String PATH = "/api/v1/storage/objects";
    /** Requests pass through the Vercel proxy, which refuses bodies above about 4.5 MB. */
    public static final long MAX_BYTES = 4L * 1024 * 1024;

    private final JdbcClient database;
    private final StorageUrlSigner signer;

    public DatabaseObjectStorage(JdbcClient database, AppProperties properties) {
        this.database = database;
        this.signer = new StorageUrlSigner(properties.security().jwtSecret());
    }

    public StorageUrlSigner signer() { return signer; }

    @Override
    public long maxObjectBytes() { return MAX_BYTES; }

    @Override
    public String createUploadUrl(String key, String contentType, long expiresInSeconds) {
        return link(Operation.PUT, key, expiresInSeconds, "ct", contentType);
    }

    @Override
    public String createDownloadUrl(String key, String fileName, long expiresInSeconds) {
        return link(Operation.GET, key, expiresInSeconds, "name", fileName);
    }

    private String link(Operation operation, String key, long expiresInSeconds, String detailName, String detail) {
        long expires = Instant.now().getEpochSecond() + expiresInSeconds;
        return PATH + "?key=" + encode(key) + "&exp=" + expires + "&" + detailName + "=" + encode(detail)
                + "&sig=" + signer.sign(operation, key, expires, detail);
    }

    public void put(String key, String contentType, byte[] content) {
        database.sql("""
                INSERT INTO stored_objects (storage_key, content, content_type, size_bytes) VALUES (:key, :content, :type, :size)
                ON CONFLICT (storage_key) DO UPDATE SET content = EXCLUDED.content, content_type = EXCLUDED.content_type,
                    size_bytes = EXCLUDED.size_bytes, created_at = now()""")
                .param("key", key).param("content", content).param("type", contentType).param("size", content.length)
                .update();
    }

    /** Whole object, or null when there is none. */
    public StoredObject get(String key) {
        return database.sql("SELECT content, content_type FROM stored_objects WHERE storage_key = :key").param("key", key)
                .query((row, number) -> new StoredObject(row.getBytes("content"), row.getString("content_type")))
                .optional().orElse(null);
    }

    public record StoredObject(byte[] content, String contentType) {}

    @Override
    public Metadata headObject(String key) {
        return database.sql("SELECT size_bytes, content_type, md5(content) AS etag FROM stored_objects WHERE storage_key = :key")
                .param("key", key)
                .query((row, number) -> new Metadata(row.getLong("size_bytes"), row.getString("content_type"), row.getString("etag")))
                .optional().orElse(null);
    }

    @Override
    public byte[] readObjectPrefix(String key, int byteCount) {
        byte[] prefix = database.sql("SELECT substring(content FROM 1 FOR :count) FROM stored_objects WHERE storage_key = :key")
                .param("key", key).param("count", Math.max(0, byteCount))
                .query((row, number) -> row.getBytes(1)).optional().orElse(null);
        if (prefix == null) throw new IllegalStateException("Không tìm thấy tệp " + key + " trong kho.");
        return prefix;
    }

    @Override
    public void deleteObject(String key) {
        database.sql("DELETE FROM stored_objects WHERE storage_key = :key").param("key", key).update();
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }
}
