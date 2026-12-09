package vn.edu.uit.careerhub.ai;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Function;

/**
 * Several Gemini keys (GEMINI_API_KEY="k1,k2,k3"). Calls start from the key that last worked; when a key is rate
 * limited or refused, the call moves on to the next one and later calls start there too.
 */
final class GeminiKeyRing {
    private final List<String> keys;
    private final AtomicInteger current = new AtomicInteger();

    GeminiKeyRing(List<String> keys) { this.keys = List.copyOf(keys); }

    int size() { return keys.size(); }

    /** Runs the call with each key in turn until one is not out of quota; other failures stop at once. */
    <T> T call(Function<String, T> withKey) {
        int start = current.get();
        AiClientException last = null;
        for (int offset = 0; offset < keys.size(); offset++) {
            int index = Math.floorMod(start + offset, keys.size());
            try {
                T result = withKey.apply(keys.get(index));
                current.set(index);
                return result;
            } catch (AiClientException error) {
                if (!keyRefused(error)) throw error;
                last = error;
            }
        }
        if (last == null) throw new AiClientException("NOT_CONFIGURED", "Chưa cấu hình GEMINI_API_KEY.");
        throw last;
    }

    /** 429 = this key's quota is used up; 400/401/403 = key expired, invalid or blocked. Another key may still work. */
    static boolean keyRefused(AiClientException error) {
        return switch (error.code()) {
            case "PROVIDER_RATE_LIMITED", "HTTP_400", "HTTP_401", "HTTP_403" -> true;
            default -> false;
        };
    }

    static List<String> parse(String value) {
        List<String> keys = new ArrayList<>();
        if (value == null) return keys;
        for (String part : value.split(",")) {
            String key = part.trim();
            if (!key.isEmpty() && !keys.contains(key)) keys.add(key);
        }
        return keys;
    }
}
