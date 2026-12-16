package vn.edu.uit.careerhub.storage;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Signs the short-lived upload and download links of {@link DatabaseObjectStorage}, the way R2 presigns its URLs:
 * whoever holds the link may do that one operation on that one object until it expires, without logging in.
 */
public final class StorageUrlSigner {
    public enum Operation { PUT, GET }

    private final byte[] key;

    public StorageUrlSigner(String secret) {
        // Derived from the JWT secret with its own label, so the same value never signs two kinds of things.
        this.key = hmac(secret.getBytes(StandardCharsets.UTF_8), "uit-career-hub/object-storage/v1");
    }

    /** {@code detail} is the content type for an upload and the file name for a download. */
    public String sign(Operation operation, String objectKey, long expiresEpochSecond, String detail) {
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString(hmac(key, operation + "\n" + objectKey + "\n" + expiresEpochSecond + "\n" + detail));
    }

    public boolean valid(Operation operation, String objectKey, long expiresEpochSecond, String detail, String signature,
            Instant now) {
        if (objectKey == null || detail == null || signature == null) return false;
        if (expiresEpochSecond < now.getEpochSecond()) return false;
        byte[] expected = sign(operation, objectKey, expiresEpochSecond, detail).getBytes(StandardCharsets.US_ASCII);
        return MessageDigest.isEqual(expected, signature.getBytes(StandardCharsets.US_ASCII));
    }

    private static byte[] hmac(byte[] key, String value) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(value.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException error) {
            throw new IllegalStateException(error);
        }
    }
}
