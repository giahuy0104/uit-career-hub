-- Kho tệp trong Postgres, dùng khi chưa cấu hình Cloudflare R2 (OBJECT_STORAGE_ENABLED=false).
-- Mỗi dòng là một tệp PDF (CV, bảng điểm, giấy xác nhận, offer); khóa giống storage_key của R2.

CREATE TABLE stored_objects (
    storage_key TEXT PRIMARY KEY CHECK (char_length(storage_key) BETWEEN 1 AND 512),
    content BYTEA NOT NULL,
    content_type TEXT,
    size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
