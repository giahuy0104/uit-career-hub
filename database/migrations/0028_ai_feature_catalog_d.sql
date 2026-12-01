-- Đợt D: sáu chức năng AI mới, mỗi chức năng một PR; danh mục tên dùng chung đặt ở đây (như 0027 cho Đợt C).
--   DUPLICATE_JOBS     phát hiện tin tuyển dụng trùng lặp bằng embedding
--   LOG_FEEDBACK       góp ý nhật ký tuần cho sinh viên trước khi nộp (Gemini)
--   DOCUMENT_CHECK     kiểm tra tài liệu sinh viên tải lên có đúng loại không (đọc trên máy chủ)
--   INTERVIEW_SLOTS    gợi ý giờ phỏng vấn không trùng lịch (quy tắc)
--   PLACEMENT_FORECAST dự báo tỉ lệ sinh viên có chỗ thực tập (học máy)
--   HELP_ASSISTANT     trợ lý hỏi đáp về quy trình, chỉ trả lời từ tài liệu hướng dẫn (embedding + Gemini)
-- Thiếu dòng trong ai_feature_settings nghĩa là đang bật, không hạn mức riêng.

ALTER TABLE ai_call_logs DROP CONSTRAINT ai_call_logs_feature_check;
ALTER TABLE ai_call_logs ADD CONSTRAINT ai_call_logs_feature_check CHECK (feature IN (
    'PLAN_REVIEW', 'WEEKLY_LOG_SUMMARY', 'JOB_MATCH', 'JOB_RANKER', 'INTERNSHIP_RISK', 'SKILL_SUGGEST', 'SEMANTIC_SEARCH',
    'APPLICANT_RANKER', 'JOB_MODERATION', 'PROFILE_REVIEW', 'PROFILE_TIPS', 'EVALUATION_SUMMARY',
    'DUPLICATE_JOBS', 'LOG_FEEDBACK', 'DOCUMENT_CHECK', 'INTERVIEW_SLOTS', 'PLACEMENT_FORECAST', 'HELP_ASSISTANT'));

ALTER TABLE ai_suggestions DROP CONSTRAINT ai_suggestions_feature_check;
ALTER TABLE ai_suggestions ADD CONSTRAINT ai_suggestions_feature_check CHECK (feature IN (
    'PLAN_REVIEW', 'WEEKLY_LOG_SUMMARY', 'JOB_MATCH', 'JOB_RANKER', 'INTERNSHIP_RISK', 'SKILL_SUGGEST', 'SEMANTIC_SEARCH',
    'APPLICANT_RANKER', 'JOB_MODERATION', 'PROFILE_REVIEW', 'PROFILE_TIPS', 'EVALUATION_SUMMARY',
    'DUPLICATE_JOBS', 'LOG_FEEDBACK', 'DOCUMENT_CHECK', 'INTERVIEW_SLOTS', 'PLACEMENT_FORECAST', 'HELP_ASSISTANT'));

ALTER TABLE ai_feature_settings DROP CONSTRAINT ai_feature_settings_feature_check;
ALTER TABLE ai_feature_settings ADD CONSTRAINT ai_feature_settings_feature_check CHECK (feature IN (
    'PLAN_REVIEW', 'WEEKLY_LOG_SUMMARY', 'JOB_MATCH', 'JOB_RANKER', 'INTERNSHIP_RISK', 'SKILL_SUGGEST', 'SEMANTIC_SEARCH',
    'APPLICANT_RANKER', 'JOB_MODERATION', 'PROFILE_REVIEW', 'PROFILE_TIPS', 'EVALUATION_SUMMARY',
    'DUPLICATE_JOBS', 'LOG_FEEDBACK', 'DOCUMENT_CHECK', 'INTERVIEW_SLOTS', 'PLACEMENT_FORECAST', 'HELP_ASSISTANT'));

ALTER TABLE ai_feature_daily_usage DROP CONSTRAINT ai_feature_daily_usage_feature_check;
ALTER TABLE ai_feature_daily_usage ADD CONSTRAINT ai_feature_daily_usage_feature_check CHECK (feature IN (
    'PLAN_REVIEW', 'WEEKLY_LOG_SUMMARY', 'JOB_MATCH', 'JOB_RANKER', 'INTERNSHIP_RISK', 'SKILL_SUGGEST', 'SEMANTIC_SEARCH',
    'APPLICANT_RANKER', 'JOB_MODERATION', 'PROFILE_REVIEW', 'PROFILE_TIPS', 'EVALUATION_SUMMARY',
    'DUPLICATE_JOBS', 'LOG_FEEDBACK', 'DOCUMENT_CHECK', 'INTERVIEW_SLOTS', 'PLACEMENT_FORECAST', 'HELP_ASSISTANT'));

ALTER TABLE ai_feedback DROP CONSTRAINT ai_feedback_feature_check;
ALTER TABLE ai_feedback ADD CONSTRAINT ai_feedback_feature_check CHECK (feature IN (
    'PLAN_REVIEW', 'WEEKLY_LOG_SUMMARY', 'JOB_MATCH', 'JOB_RANKER', 'INTERNSHIP_RISK', 'SKILL_SUGGEST', 'SEMANTIC_SEARCH',
    'APPLICANT_RANKER', 'JOB_MODERATION', 'PROFILE_REVIEW', 'PROFILE_TIPS', 'EVALUATION_SUMMARY',
    'DUPLICATE_JOBS', 'LOG_FEEDBACK', 'DOCUMENT_CHECK', 'INTERVIEW_SLOTS', 'PLACEMENT_FORECAST', 'HELP_ASSISTANT'));

-- Trợ lý hỏi đáp lưu vector từng đoạn tài liệu hướng dẫn cùng chỗ với vector tin tuyển dụng.
ALTER TABLE text_embeddings DROP CONSTRAINT text_embeddings_kind_check;
ALTER TABLE text_embeddings ADD CONSTRAINT text_embeddings_kind_check CHECK (kind IN ('JOB_DOCUMENT', 'SKILL', 'CATEGORY', 'HELP_CHUNK'));
