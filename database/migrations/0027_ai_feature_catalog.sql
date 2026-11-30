-- Đợt C: năm chức năng AI mới, mỗi chức năng một PR nhưng dùng chung danh mục tên ở đây để các PR không phải
-- lần lượt sửa cùng một ràng buộc. Danh sách thống nhất cho mọi bảng AI:
--   có sẵn: PLAN_REVIEW, WEEKLY_LOG_SUMMARY, JOB_MATCH, JOB_RANKER, INTERNSHIP_RISK, SKILL_SUGGEST, SEMANTIC_SEARCH
--   mới:    APPLICANT_RANKER   xếp hạng ứng viên cho doanh nghiệp (học máy)
--           JOB_MODERATION     hỗ trợ UIT duyệt tin tuyển dụng (quy tắc + Gemini)
--           PROFILE_REVIEW     hỗ trợ UIT duyệt hồ sơ, đối chiếu CV (chạy trên máy chủ)
--           PROFILE_TIPS       gợi ý sinh viên hoàn thiện hồ sơ (học máy)
--           EVALUATION_SUMMARY tóm tắt đánh giá cuối kỳ thực tập (Gemini)
-- ai_suggestions trước đây chỉ cho 3 chức năng Gemini đầu; nay dùng chung danh sách.

ALTER TABLE ai_call_logs DROP CONSTRAINT ai_call_logs_feature_check;
ALTER TABLE ai_call_logs ADD CONSTRAINT ai_call_logs_feature_check CHECK (feature IN (
    'PLAN_REVIEW', 'WEEKLY_LOG_SUMMARY', 'JOB_MATCH', 'JOB_RANKER', 'INTERNSHIP_RISK', 'SKILL_SUGGEST', 'SEMANTIC_SEARCH',
    'APPLICANT_RANKER', 'JOB_MODERATION', 'PROFILE_REVIEW', 'PROFILE_TIPS', 'EVALUATION_SUMMARY'));

ALTER TABLE ai_suggestions DROP CONSTRAINT ai_suggestions_feature_check;
ALTER TABLE ai_suggestions ADD CONSTRAINT ai_suggestions_feature_check CHECK (feature IN (
    'PLAN_REVIEW', 'WEEKLY_LOG_SUMMARY', 'JOB_MATCH', 'JOB_RANKER', 'INTERNSHIP_RISK', 'SKILL_SUGGEST', 'SEMANTIC_SEARCH',
    'APPLICANT_RANKER', 'JOB_MODERATION', 'PROFILE_REVIEW', 'PROFILE_TIPS', 'EVALUATION_SUMMARY'));

ALTER TABLE ai_feature_settings DROP CONSTRAINT ai_feature_settings_feature_check;
ALTER TABLE ai_feature_settings ADD CONSTRAINT ai_feature_settings_feature_check CHECK (feature IN (
    'PLAN_REVIEW', 'WEEKLY_LOG_SUMMARY', 'JOB_MATCH', 'JOB_RANKER', 'INTERNSHIP_RISK', 'SKILL_SUGGEST', 'SEMANTIC_SEARCH',
    'APPLICANT_RANKER', 'JOB_MODERATION', 'PROFILE_REVIEW', 'PROFILE_TIPS', 'EVALUATION_SUMMARY'));

ALTER TABLE ai_feature_daily_usage DROP CONSTRAINT ai_feature_daily_usage_feature_check;
ALTER TABLE ai_feature_daily_usage ADD CONSTRAINT ai_feature_daily_usage_feature_check CHECK (feature IN (
    'PLAN_REVIEW', 'WEEKLY_LOG_SUMMARY', 'JOB_MATCH', 'JOB_RANKER', 'INTERNSHIP_RISK', 'SKILL_SUGGEST', 'SEMANTIC_SEARCH',
    'APPLICANT_RANKER', 'JOB_MODERATION', 'PROFILE_REVIEW', 'PROFILE_TIPS', 'EVALUATION_SUMMARY'));

ALTER TABLE ai_feedback DROP CONSTRAINT ai_feedback_feature_check;
ALTER TABLE ai_feedback ADD CONSTRAINT ai_feedback_feature_check CHECK (feature IN (
    'PLAN_REVIEW', 'WEEKLY_LOG_SUMMARY', 'JOB_MATCH', 'JOB_RANKER', 'INTERNSHIP_RISK', 'SKILL_SUGGEST', 'SEMANTIC_SEARCH',
    'APPLICANT_RANKER', 'JOB_MODERATION', 'PROFILE_REVIEW', 'PROFILE_TIPS', 'EVALUATION_SUMMARY'));

-- Dòng cài đặt chỉ thêm cho chức năng đã có trong code; chức năng của PR sau tự thêm dòng của mình.
-- Thiếu dòng nghĩa là đang bật, không hạn mức riêng.
INSERT INTO ai_feature_settings (feature) VALUES ('APPLICANT_RANKER') ON CONFLICT (feature) DO NOTHING;
