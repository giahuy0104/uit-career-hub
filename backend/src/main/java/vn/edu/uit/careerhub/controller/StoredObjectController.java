package vn.edu.uit.careerhub.controller;

import java.nio.charset.StandardCharsets;
import java.time.Instant;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import vn.edu.uit.careerhub.storage.DatabaseObjectStorage;
import vn.edu.uit.careerhub.storage.StorageUrlSigner.Operation;

/** Upload and download links of {@link DatabaseObjectStorage}. The signature is the permission, as with R2 links. */
@RestController
@RequestMapping(DatabaseObjectStorage.PATH)
public class StoredObjectController {
    private final DatabaseObjectStorage storage;

    public StoredObjectController(ObjectProvider<DatabaseObjectStorage> storage) {
        this.storage = storage.getIfAvailable();
    }

    @PutMapping
    ResponseEntity<Void> upload(@RequestParam(required = false) String key, @RequestParam(required = false) Long exp,
            @RequestParam(value = "ct", required = false) String contentType, @RequestParam(required = false) String sig, @RequestHeader(value = HttpHeaders.CONTENT_TYPE, required = false) String sentType,
            @RequestBody(required = false) byte[] body) {
        if (storage == null) return ResponseEntity.notFound().build();
        if (exp == null || !storage.signer().valid(Operation.PUT, key, exp, contentType, sig, Instant.now())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        if (sentType == null || !contentType.equalsIgnoreCase(sentType.split(";")[0].strip())) {
            return ResponseEntity.status(HttpStatus.UNSUPPORTED_MEDIA_TYPE).build();
        }
        if (body == null || body.length == 0) return ResponseEntity.badRequest().build();
        if (body.length > DatabaseObjectStorage.MAX_BYTES) return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE).build();
        storage.put(key, contentType, body);
        return ResponseEntity.ok().build();
    }

    @GetMapping
    ResponseEntity<byte[]> download(@RequestParam(required = false) String key, @RequestParam(required = false) Long exp,
            @RequestParam(required = false) String name, @RequestParam(required = false) String sig) {
        if (storage == null) return ResponseEntity.notFound().build();
        if (exp == null || !storage.signer().valid(Operation.GET, key, exp, name, sig, Instant.now())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        DatabaseObjectStorage.StoredObject object = storage.get(key);
        if (object == null) return ResponseEntity.notFound().build();
        MediaType type = object.contentType() == null ? MediaType.APPLICATION_OCTET_STREAM : MediaType.parseMediaType(object.contentType());
        return ResponseEntity.ok().contentType(type)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name, StandardCharsets.UTF_8).build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .cacheControl(CacheControl.noStore().cachePrivate())
                .body(object.content());
    }
}
