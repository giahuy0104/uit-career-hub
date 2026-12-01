-- Dữ liệu demo để tự kiểm thử và trình bày các chức năng AI / machine learning.
-- Chạy được trên local và public (không xoá, không sửa dữ liệu thật). Chạy lại nhiều lần không sao.
-- Tài khoản demo: doanh nghiệp có email đuôi ".demo"; sinh viên có email "demo.<tên>@student.uit.edu.vn"
-- (MSSV thật toàn là số nên không trùng), mã sinh viên "DEMO-xx", mã doanh nghiệp "DEMO-xxx".
-- Mật khẩu demo dùng chung với seed development: nên đổi trên môi trường public.
-- Mọi id được tạo cố định bằng md5('showcase:<khoá>') để chạy lại không sinh bản trùng.
BEGIN;

-- Cần tài khoản cán bộ UIT của seed gốc (người duyệt tin, xác nhận thực tập).
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM users WHERE id = '00000000-0000-4000-8000-000000000001' AND role = 'UIT_ADMIN') THEN
        RAISE EXCEPTION 'Thiếu tài khoản admin.career@uit.edu.vn của seed gốc';
    END IF;
END $$;

CREATE TEMP TABLE sc_admin ON COMMIT DROP AS SELECT '00000000-0000-4000-8000-000000000001'::uuid id;

-- Dừng nếu một email demo đã thuộc về tài khoản khác (không bao giờ ghi đè tài khoản thật).
CREATE TEMP TABLE sc_guard ON COMMIT DROP AS
SELECT email FROM users WHERE (lower(email) LIKE '%.demo' OR lower(email) LIKE 'demo.%@student.uit.edu.vn') AND id::text NOT IN (
    SELECT md5('showcase:user:' || k)::uuid::text FROM (VALUES ('songhan'), ('mayxanh'), ('quan'), ('anh'), ('tung'), ('thao'), ('bao'),
        ('han'), ('luc'), ('vy'), ('long')) v(k));
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM sc_guard) THEN RAISE EXCEPTION 'Email demo đã thuộc tài khoản khác'; END IF;
END $$;

-- ===== Danh mục kỹ năng: chỉ thêm kỹ năng chưa có (so theo tên) =====
INSERT INTO skills (id, slug, name)
SELECT md5('showcase:skill:' || s.slug)::uuid, s.slug, s.name
FROM (VALUES ('docker', 'Docker'), ('javascript', 'JavaScript'), ('typescript', 'TypeScript'),
             ('nodejs', 'Node.js'), ('sql', 'SQL'), ('git', 'Git'), ('kubernetes', 'Kubernetes'),
             ('flutter', 'Flutter'), ('machine-learning', 'Machine Learning'), ('power-bi', 'Power BI'),
             ('kiem-thu-tu-dong', 'Kiểm thử tự động')) s(slug, name)
WHERE NOT EXISTS (SELECT 1 FROM skills k WHERE lower(k.name) = lower(s.name))
ON CONFLICT DO NOTHING;

CREATE TEMP TABLE sc_skill ON COMMIT DROP AS
SELECT DISTINCT ON (lower(name)) lower(name) k, id FROM skills ORDER BY lower(name), created_at, id;

-- ===== Doanh nghiệp giả định =====
CREATE TEMP TABLE sc_company (k text, code text, name text, legal text, industry text, size text, descr text, address text,
                              email text, person text, title text) ON COMMIT DROP;
INSERT INTO sc_company VALUES
  ('songhan', 'DEMO-SONGHAN', 'Sông Hàn Software (demo)', 'Công ty TNHH Phần mềm Sông Hàn (dữ liệu demo)',
   'Dịch vụ phần mềm', '100-500', 'Doanh nghiệp giả định phục vụ demo: phát triển phần mềm quản lý và ứng dụng di động cho khách hàng trong nước.',
   'TP. Thủ Đức, TP. Hồ Chí Minh', 'tuyendung@songhan.demo', 'Đặng Thu Trang', 'Trưởng nhóm tuyển dụng'),
  ('mayxanh', 'DEMO-MAYXANH', 'Mây Xanh Data (demo)', 'Công ty Cổ phần Dữ liệu Mây Xanh (dữ liệu demo)',
   'Phân tích dữ liệu', '50-100', 'Doanh nghiệp giả định phục vụ demo: phân tích dữ liệu bán lẻ và xây dựng mô hình dự báo.',
   'Quận 3, TP. Hồ Chí Minh', 'hr@mayxanh.demo', 'Lâm Quốc Việt', 'Chuyên viên nhân sự');

INSERT INTO users (id, email, role, status, email_verified_at)
SELECT md5('showcase:user:' || k)::uuid, email, 'COMPANY', 'ACTIVE', now() FROM sc_company
ON CONFLICT DO NOTHING;

INSERT INTO companies (id, code, name, legal_name, industry, company_size, description, address, partner_status, verified_at,
                       created_by_user_id, tax_code)
SELECT md5('showcase:company:' || k)::uuid, code, name, legal, industry, size, descr, address, 'ACTIVE', now() - interval '200 days',
       (SELECT id FROM sc_admin), code || '-TAX'
FROM sc_company
ON CONFLICT DO NOTHING;

INSERT INTO company_users (id, user_id, company_id, full_name, title, is_primary)
SELECT md5('showcase:company-user:' || k)::uuid, md5('showcase:user:' || k)::uuid, md5('showcase:company:' || k)::uuid,
       person, title, true
FROM sc_company
ON CONFLICT DO NOTHING;

-- ===== Sinh viên giả định =====
-- k, email, mã, họ tên, khoa, ngành, khoá, GPA, kỹ năng, nhóm ngành mong muốn, có CV đã xác minh
CREATE TEMP TABLE sc_student (k text, email text, code text, name text, faculty text, major text, cohort text, gpa numeric,
                              skills text[], categories text[], cv boolean) ON COMMIT DROP;
INSERT INTO sc_student VALUES
  ('quan', 'demo.quan.do@student.uit.edu.vn', 'DEMO-01', 'Đỗ Minh Quân', 'Công nghệ phần mềm', 'Kỹ thuật phần mềm', '2022', 3.55,
   ARRAY['java', 'spring boot', 'postgresql', 'docker', 'git'], ARRAY['SOFTWARE_ENGINEERING'], true),
  ('anh', 'demo.anh.ho@student.uit.edu.vn', 'DEMO-02', 'Hồ Ngọc Ánh', 'Công nghệ phần mềm', 'Kỹ thuật phần mềm', '2022', 3.20,
   ARRAY['react', 'typescript', 'javascript', 'git'], ARRAY['SOFTWARE_ENGINEERING'], true),
  ('tung', 'demo.tung.ly@student.uit.edu.vn', 'DEMO-03', 'Lý Thanh Tùng', 'Khoa học và Kỹ thuật thông tin', 'Khoa học dữ liệu', '2022', 3.35,
   ARRAY['python', 'sql', 'power bi'], ARRAY['DATA_ENGINEERING'], true),
  ('thao', 'demo.thao.mai@student.uit.edu.vn', 'DEMO-04', 'Mai Phương Thảo', 'Hệ thống thông tin', 'Hệ thống thông tin', '2022', 2.65,
   ARRAY['git'], ARRAY[]::text[], false),
  ('bao', 'demo.bao.trinh@student.uit.edu.vn', 'DEMO-05', 'Trịnh Gia Bảo', 'Công nghệ phần mềm', 'Kỹ thuật phần mềm', '2022', 3.45,
   ARRAY['java', 'spring boot', 'postgresql', 'docker', 'git'], ARRAY['SOFTWARE_ENGINEERING'], true),
  ('han', 'demo.han.chau@student.uit.edu.vn', 'DEMO-06', 'Châu Ngọc Hân', 'Hệ thống thông tin', 'Hệ thống thông tin', '2022', 3.00,
   ARRAY['node.js', 'javascript', 'sql'], ARRAY['INFORMATION_SYSTEMS'], true),
  ('luc', 'demo.luc.duong@student.uit.edu.vn', 'DEMO-07', 'Dương Văn Lực', 'Mạng máy tính và Truyền thông', 'Mạng máy tính', '2022', 2.55,
   ARRAY['docker'], ARRAY['SOFTWARE_ENGINEERING'], false),
  ('vy', 'demo.vy.kieu@student.uit.edu.vn', 'DEMO-08', 'Kiều Thanh Vy', 'Công nghệ phần mềm', 'Kỹ thuật phần mềm', '2021', 3.70,
   ARRAY['java', 'sql', 'kiểm thử tự động', 'git'], ARRAY['SOFTWARE_ENGINEERING'], true),
  ('long', 'demo.long.ta@student.uit.edu.vn', 'DEMO-09', 'Tạ Đức Long', 'Công nghệ phần mềm', 'Kỹ thuật phần mềm', '2022', 3.10,
   ARRAY['node.js', 'javascript'], ARRAY['SOFTWARE_ENGINEERING'], false);

INSERT INTO users (id, email, role, status, email_verified_at)
SELECT md5('showcase:user:' || k)::uuid, email, 'STUDENT', 'ACTIVE', now() FROM sc_student
ON CONFLICT DO NOTHING;

-- Cập nhật email nếu bản demo cũ dùng email khác (chỉ chạm tài khoản demo).
UPDATE users u SET email = s.email, updated_at = now()
FROM sc_student s WHERE u.id = md5('showcase:user:' || s.k)::uuid AND u.email <> s.email;

INSERT INTO student_profiles (id, user_id, student_code, full_name, faculty, major, cohort, gpa, academic_status,
                              preferred_opportunity_types)
SELECT md5('showcase:student:' || k)::uuid, md5('showcase:user:' || k)::uuid, code, name, faculty, major, cohort, gpa, 'ACTIVE',
       ARRAY['INTERNSHIP']
FROM sc_student
ON CONFLICT DO NOTHING;

INSERT INTO student_skills (student_profile_id, skill_id)
SELECT md5('showcase:student:' || s.k)::uuid, sk.id
FROM sc_student s CROSS JOIN unnest(s.skills) u(skill) JOIN sc_skill sk ON sk.k = u.skill
ON CONFLICT DO NOTHING;

INSERT INTO student_preferred_categories (student_profile_id, category_id)
SELECT md5('showcase:student:' || s.k)::uuid, c.id
FROM sc_student s CROSS JOIN unnest(s.categories) u(category) JOIN categories c ON c.code = u.category
ON CONFLICT DO NOTHING;

INSERT INTO student_documents (id, student_profile_id, document_type, file_name, mime_type, file_size_bytes, storage_key, checksum,
                               version, is_default, verification_status)
SELECT md5('showcase:cv:' || k)::uuid, md5('showcase:student:' || k)::uuid, 'CV', 'CV_' || code || '.pdf', 'application/pdf', 350000,
       'demo-showcase/' || code || '/cv-v1.pdf', 'demo-showcase-' || code, 1, true, 'VERIFIED'
FROM sc_student WHERE cv
ON CONFLICT DO NOTHING;

-- Mật khẩu: dùng chung mã băm với seed development, chỉ đặt khi tài khoản demo chưa có mật khẩu.
UPDATE users
SET password_hash = CASE role
        WHEN 'STUDENT' THEN '$2b$12$YZNYL5mmr3wfgZVUWL8xV.eTjKfFT2SGeB3CJV/AoL0ejezDJNVHO'
        WHEN 'COMPANY' THEN '$2b$12$bpeb3YUbDmyTJzxS1is7/u43JFCSLjXIMmj2FNT0OwXcqoJDdOFcy'
    END,
    password_changed_at = now()
WHERE password_hash IS NULL
  AND id IN (SELECT md5('showcase:user:' || k)::uuid FROM sc_student UNION ALL SELECT md5('showcase:user:' || k)::uuid FROM sc_company);

-- ===== Tin tuyển dụng =====
-- k, doanh nghiệp, tiêu đề, loại, hình thức, nơi làm, mô tả, yêu cầu, quyền lợi, số lượng, hạn (ngày tới), trạng thái,
-- gửi duyệt cách đây (ngày), kỹ năng bắt buộc, nhóm ngành
CREATE TEMP TABLE sc_job (k text, company text, title text, kind text, mode text, location text, descr text, req text, benefits text,
                          positions int, deadline int, status text, submitted int, skills text[], category text) ON COMMIT DROP;
INSERT INTO sc_job VALUES
  ('backend', 'songhan', 'Thực tập sinh Java Backend', 'INTERNSHIP', 'HYBRID', 'TP. Thủ Đức, TP. Hồ Chí Minh',
   'Tham gia nhóm phát triển hệ thống quản lý kho cho khách hàng bán lẻ: viết REST API bằng Spring Boot, thiết kế bảng dữ liệu PostgreSQL, viết kiểm thử đơn vị và đóng gói dịch vụ bằng Docker.',
   'Sinh viên năm 3 trở lên ngành CNTT. Nắm vững Java và lập trình hướng đối tượng, biết Spring Boot và SQL. Biết Git; biết Docker là lợi thế.',
   'Phụ cấp 5 triệu đồng/tháng, mentor kèm 1-1, hỗ trợ báo cáo thực tập và cơ hội nhận chính thức.', 3, 30, 'RECRUITING', 12,
   ARRAY['java', 'spring boot', 'postgresql'], 'SOFTWARE_ENGINEERING'),
  ('mobile', 'songhan', 'Thực tập sinh Mobile Flutter', 'INTERNSHIP', 'ONSITE', 'TP. Thủ Đức, TP. Hồ Chí Minh',
   'Phát triển ứng dụng di động đặt lịch dịch vụ bằng Flutter: dựng màn hình theo thiết kế Figma, gọi API, quản lý trạng thái và phát hành bản thử nghiệm.',
   'Biết Dart hoặc Flutter, hiểu vòng đời ứng dụng di động, biết dùng Git. Có sản phẩm cá nhân trên kho ứng dụng là lợi thế.',
   'Phụ cấp 4 triệu đồng/tháng, được cấp thiết bị thử nghiệm, xác nhận thực tập.', 2, 40, 'RECRUITING', 10,
   ARRAY['flutter', 'git'], 'SOFTWARE_ENGINEERING'),
  ('devops', 'songhan', 'Thực tập sinh DevOps', 'INTERNSHIP', 'HYBRID', 'TP. Thủ Đức, TP. Hồ Chí Minh',
   'Hỗ trợ xây dựng quy trình CI/CD, viết Dockerfile và cấu hình triển khai lên Kubernetes, theo dõi log và cảnh báo của hệ thống.',
   'Biết Linux cơ bản, Docker và Git. Hiểu mạng máy tính căn bản; đã tìm hiểu Kubernetes là lợi thế.',
   'Phụ cấp 5 triệu đồng/tháng, được học chứng chỉ cloud do công ty tài trợ.', 1, 25, 'RECRUITING', 9,
   ARRAY['docker', 'kubernetes', 'git'], 'SOFTWARE_ENGINEERING'),
  ('data', 'mayxanh', 'Thực tập sinh Phân tích dữ liệu', 'INTERNSHIP', 'HYBRID', 'Quận 3, TP. Hồ Chí Minh',
   'Làm sạch và phân tích dữ liệu bán hàng của chuỗi bán lẻ, viết truy vấn SQL, dựng báo cáo Power BI cho phòng kinh doanh và trình bày kết quả hằng tuần.',
   'Thành thạo SQL, biết Python (pandas) và một công cụ trực quan hoá như Power BI. Cẩn thận, trình bày rõ ràng.',
   'Phụ cấp 4,5 triệu đồng/tháng, làm việc với dữ liệu thật, mentor là chuyên gia phân tích.', 2, 35, 'RECRUITING', 15,
   ARRAY['sql', 'python', 'power bi'], 'DATA_ENGINEERING'),
  ('ml', 'mayxanh', 'Thực tập sinh Machine Learning', 'INTERNSHIP', 'ONSITE', 'Quận 3, TP. Hồ Chí Minh',
   'Tham gia xây dựng mô hình dự báo nhu cầu hàng hoá: chuẩn bị đặc trưng, huấn luyện và đánh giá mô hình, viết báo cáo so sánh các phương pháp.',
   'Biết Python, nắm kiến thức xác suất thống kê và machine learning cơ bản (hồi quy, cây quyết định). Biết SQL là lợi thế.',
   'Phụ cấp 6 triệu đồng/tháng, được dùng máy chủ GPU của công ty.', 1, 45, 'RECRUITING', 7,
   ARRAY['python', 'machine learning'], 'DATA_ENGINEERING'),
  ('frontend', 'mayxanh', 'Thực tập sinh Frontend React', 'INTERNSHIP', 'REMOTE', 'Làm việc từ xa',
   'Phát triển giao diện dashboard phân tích bằng React và TypeScript: dựng biểu đồ, bảng lọc dữ liệu, tối ưu hiệu năng hiển thị.',
   'Biết JavaScript, React; đã dùng TypeScript là lợi thế. Có cảm nhận tốt về giao diện.',
   'Phụ cấp 4 triệu đồng/tháng, làm việc từ xa linh hoạt.', 2, 30, 'RECRUITING', 11,
   ARRAY['react', 'javascript'], 'SOFTWARE_ENGINEERING'),
  ('node-old', 'songhan', 'Thực tập sinh Backend Node.js (đợt hè)', 'INTERNSHIP', 'HYBRID', 'TP. Thủ Đức, TP. Hồ Chí Minh',
   'Phát triển dịch vụ thanh toán và đối soát bằng Node.js, viết truy vấn SQL và kiểm thử API.',
   'Biết JavaScript hoặc Node.js, SQL và Git.', 'Phụ cấp, mentor và xác nhận thực tập.', 6, -15, 'CLOSED', 170,
   ARRAY['node.js', 'sql'], 'SOFTWARE_ENGINEERING'),
  -- Ba tin chờ UIT duyệt: một tin có dấu hiệu thu phí, một tin đăng lại gần như y hệt, một tin bình thường để so sánh.
  ('fee', 'mayxanh', 'Cộng tác viên nhập liệu tại nhà, thu nhập cao', 'PART_TIME', 'REMOTE', 'Làm việc từ xa',
   'Nhập liệu đơn hàng tại nhà, chỉ cần điện thoại. Thu nhập 500.000 - 1.000.000 đồng/ngày, nhận lương ngay trong ngày.',
   'Không cần kinh nghiệm. Ứng viên đóng phí đào tạo và giữ chỗ 450.000 đồng trước khi nhận việc, phí được hoàn lại sau 1 tháng. Liên hệ qua Zalo cá nhân để được hướng dẫn chuyển khoản.',
   'Thu nhập cao, thời gian tự do.', 50, 20, 'PENDING_UIT_REVIEW', 1, ARRAY[]::text[], 'INFORMATION_SYSTEMS'),
  ('backend-repost', 'songhan', 'Thực tập sinh Java Backend (đợt 2)', 'INTERNSHIP', 'HYBRID', 'TP. Thủ Đức, TP. Hồ Chí Minh',
   'Tham gia nhóm phát triển hệ thống quản lý kho cho khách hàng bán lẻ: viết REST API bằng Spring Boot, thiết kế bảng dữ liệu PostgreSQL, viết kiểm thử đơn vị và đóng gói dịch vụ bằng Docker.',
   'Sinh viên năm 3 trở lên ngành CNTT. Nắm vững Java và lập trình hướng đối tượng, biết Spring Boot và SQL. Biết Git; biết Docker là lợi thế.',
   'Phụ cấp 5 triệu đồng/tháng, mentor kèm 1-1, hỗ trợ báo cáo thực tập.', 3, 50, 'PENDING_UIT_REVIEW', 1,
   ARRAY['java', 'spring boot', 'postgresql'], 'SOFTWARE_ENGINEERING'),
  ('qa', 'songhan', 'Thực tập sinh Kiểm thử phần mềm', 'INTERNSHIP', 'HYBRID', 'TP. Thủ Đức, TP. Hồ Chí Minh',
   'Viết test case cho ứng dụng web quản lý kho, thực hiện kiểm thử thủ công và xây dựng kịch bản kiểm thử tự động cho API.',
   'Hiểu quy trình phát triển phần mềm, cẩn thận, biết SQL cơ bản. Biết một ngôn ngữ lập trình để viết kiểm thử tự động là lợi thế.',
   'Phụ cấp 4 triệu đồng/tháng, mentor QA nhiều kinh nghiệm.', 2, 40, 'PENDING_UIT_REVIEW', 2,
   ARRAY['kiểm thử tự động', 'sql'], 'SOFTWARE_ENGINEERING');

INSERT INTO job_posts (id, company_id, created_by_user_id, reviewed_by_user_id, title, opportunity_type, work_mode, location,
                       description, requirements, benefits, positions, deadline, status, submitted_at, reviewed_at)
SELECT md5('showcase:job:' || k)::uuid, md5('showcase:company:' || company)::uuid, md5('showcase:user:' || company)::uuid,
       CASE WHEN status = 'PENDING_UIT_REVIEW' THEN NULL ELSE (SELECT id FROM sc_admin) END,
       title, kind, mode, location, descr, req, benefits, positions, current_date + deadline, status,
       now() - submitted * interval '1 day',
       CASE WHEN status = 'PENDING_UIT_REVIEW' THEN NULL ELSE now() - (submitted - 1) * interval '1 day' END
FROM sc_job
ON CONFLICT DO NOTHING;

INSERT INTO job_post_categories (job_post_id, category_id)
SELECT md5('showcase:job:' || j.k)::uuid, c.id FROM sc_job j JOIN categories c ON c.code = j.category
ON CONFLICT DO NOTHING;

INSERT INTO job_post_skills (job_post_id, skill_id, is_required)
SELECT md5('showcase:job:' || j.k)::uuid, sk.id, true
FROM sc_job j CROSS JOIN unnest(j.skills) u(skill) JOIN sc_skill sk ON sk.k = u.skill
ON CONFLICT DO NOTHING;

-- Lịch sử tin: DRAFT -> PENDING_UIT_REVIEW (-> RECRUITING) (-> CLOSED).
INSERT INTO job_post_status_history (id, job_post_id, command_id, from_status, to_status, actor_type, actor_user_id, reason_code, note,
                                     created_at)
SELECT md5('showcase:job-history:' || j.k || ':' || s.n)::uuid, md5('showcase:job:' || j.k)::uuid,
       md5('showcase:job-command:' || j.k || ':' || s.n)::uuid, s.from_status, s.to_status,
       CASE WHEN s.to_status = 'RECRUITING' THEN 'UIT_ADMIN' ELSE 'COMPANY' END,
       CASE WHEN s.to_status = 'RECRUITING' THEN (SELECT id FROM sc_admin) ELSE md5('showcase:user:' || j.company)::uuid END,
       CASE WHEN s.to_status = 'CLOSED' THEN 'POSITIONS_FILLED' END, NULL,
       CASE WHEN s.to_status = 'CLOSED' THEN now() - interval '20 days' ELSE now() - (j.submitted + 1 - s.n) * interval '1 day' END
FROM sc_job j
CROSS JOIN LATERAL (VALUES (0, NULL, 'DRAFT'), (1, 'DRAFT', 'PENDING_UIT_REVIEW'), (2, 'PENDING_UIT_REVIEW', 'RECRUITING'),
                           (3, 'RECRUITING', 'CLOSED')) s(n, from_status, to_status)
WHERE s.n < CASE j.status WHEN 'PENDING_UIT_REVIEW' THEN 2 WHEN 'RECRUITING' THEN 3 ELSE 4 END
ON CONFLICT DO NOTHING;

-- ===== Đơn ứng tuyển =====
-- k, sinh viên, tin, các trạng thái đã đi qua (theo thứ tự), nộp cách đây (ngày). Mỗi bước cách nhau 2 ngày.
CREATE TEMP TABLE sc_app (k text, student text, job text, path text[], days int) ON COMMIT DROP;
INSERT INTO sc_app VALUES
  ('quan-backend', 'quan', 'backend', ARRAY['UIT_REVIEWING', 'FORWARDED_TO_COMPANY', 'COMPANY_REVIEWING'], 6),
  ('anh-backend', 'anh', 'backend', ARRAY['UIT_REVIEWING', 'FORWARDED_TO_COMPANY'], 4),
  ('thao-backend', 'thao', 'backend', ARRAY['UIT_REVIEWING', 'FORWARDED_TO_COMPANY', 'COMPANY_REVIEWING'], 5),
  ('quan-devops', 'quan', 'devops', ARRAY['UIT_REVIEWING'], 1),
  ('thao-mobile', 'thao', 'mobile', ARRAY['UIT_REVIEWING'], 1),
  ('anh-frontend', 'anh', 'frontend', ARRAY['UIT_REVIEWING', 'FORWARDED_TO_COMPANY', 'COMPANY_REVIEWING', 'INTERVIEW_INVITED'], 8),
  ('tung-data', 'tung', 'data', ARRAY['UIT_REVIEWING', 'FORWARDED_TO_COMPANY', 'COMPANY_REVIEWING', 'INTERVIEW_INVITED',
                                      'OFFER_PENDING_STUDENT'], 12),
  ('tung-ml', 'tung', 'ml', ARRAY['UIT_REVIEWING', 'FORWARDED_TO_COMPANY', 'COMPANY_REVIEWING'], 6),
  ('thao-frontend', 'thao', 'frontend', ARRAY['UIT_REVIEWING', 'FORWARDED_TO_COMPANY', 'COMPANY_REVIEWING', 'NOT_SUITABLE'], 10),
  ('bao-node', 'bao', 'node-old', ARRAY['UIT_REVIEWING', 'FORWARDED_TO_COMPANY', 'COMPANY_REVIEWING', 'INTERVIEW_INVITED',
                                        'OFFER_PENDING_STUDENT', 'ACCEPTED_PENDING_UIT_CONFIRMATION', 'HIRED'], 60),
  ('han-node', 'han', 'node-old', ARRAY['UIT_REVIEWING', 'FORWARDED_TO_COMPANY', 'COMPANY_REVIEWING', 'INTERVIEW_INVITED',
                                        'OFFER_PENDING_STUDENT', 'ACCEPTED_PENDING_UIT_CONFIRMATION', 'HIRED'], 60),
  ('luc-node', 'luc', 'node-old', ARRAY['UIT_REVIEWING', 'FORWARDED_TO_COMPANY', 'COMPANY_REVIEWING', 'INTERVIEW_INVITED',
                                        'OFFER_PENDING_STUDENT', 'ACCEPTED_PENDING_UIT_CONFIRMATION', 'HIRED'], 60),
  ('vy-node', 'vy', 'node-old', ARRAY['UIT_REVIEWING', 'FORWARDED_TO_COMPANY', 'COMPANY_REVIEWING', 'INTERVIEW_INVITED',
                                      'OFFER_PENDING_STUDENT', 'ACCEPTED_PENDING_UIT_CONFIRMATION', 'HIRED'], 150),
  ('long-node', 'long', 'node-old', ARRAY['UIT_REVIEWING', 'FORWARDED_TO_COMPANY', 'COMPANY_REVIEWING', 'INTERVIEW_INVITED',
                                          'OFFER_PENDING_STUDENT', 'ACCEPTED_PENDING_UIT_CONFIRMATION', 'HIRED'], 30);

INSERT INTO applications (id, student_profile_id, job_post_id, status, consented_at, submitted_at, last_transition_at, accepted_at,
                          placement_confirmed_at)
SELECT md5('showcase:app:' || k)::uuid, md5('showcase:student:' || student)::uuid, md5('showcase:job:' || job)::uuid,
       path[cardinality(path)], now() - days * interval '1 day', now() - days * interval '1 day',
       now() - (days - 2 * (cardinality(path) - 1)) * interval '1 day',
       CASE WHEN 'ACCEPTED_PENDING_UIT_CONFIRMATION' = ANY (path) THEN now() - (days - 10) * interval '1 day' END,
       CASE WHEN 'HIRED' = ANY (path) THEN now() - (days - 12) * interval '1 day' END
FROM sc_app
ON CONFLICT DO NOTHING;

INSERT INTO application_status_history (id, application_id, command_id, from_status, to_status, actor_type, actor_user_id, reason_code,
                                        note, created_at)
SELECT md5('showcase:app-history:' || a.k || ':' || s.n)::uuid, md5('showcase:app:' || a.k)::uuid,
       md5('showcase:app-command:' || a.k || ':' || s.n)::uuid,
       CASE WHEN s.n > 1 THEN a.path[s.n - 1] END, s.status,
       CASE WHEN s.status IN ('UIT_REVIEWING', 'ACCEPTED_PENDING_UIT_CONFIRMATION') THEN 'STUDENT'
            WHEN s.status IN ('FORWARDED_TO_COMPANY', 'HIRED') THEN 'UIT_ADMIN' ELSE 'COMPANY' END,
       CASE WHEN s.status IN ('UIT_REVIEWING', 'ACCEPTED_PENDING_UIT_CONFIRMATION') THEN md5('showcase:user:' || a.student)::uuid
            WHEN s.status IN ('FORWARDED_TO_COMPANY', 'HIRED') THEN (SELECT id FROM sc_admin)
            ELSE md5('showcase:user:' || j.company)::uuid END,
       CASE WHEN s.status = 'NOT_SUITABLE' THEN 'SKILLS_MISMATCH' END,
       CASE WHEN s.status = 'NOT_SUITABLE' THEN 'Chưa có kinh nghiệm React và TypeScript theo yêu cầu.' END,
       now() - (a.days - 2 * (s.n - 1)) * interval '1 day'
FROM sc_app a JOIN sc_job j ON j.k = a.job
CROSS JOIN LATERAL unnest(a.path) WITH ORDINALITY s(status, n)
ON CONFLICT DO NOTHING;

-- Phỏng vấn: đã xong với các đơn đã qua bước phỏng vấn, sắp tới với Hồ Ngọc Ánh.
INSERT INTO interviews (id, application_id, created_by_user_id, scheduled_at, time_zone, mode, meeting_url, interviewer_name, status)
SELECT md5('showcase:interview:' || a.k)::uuid, md5('showcase:app:' || a.k)::uuid, md5('showcase:user:' || j.company)::uuid,
       CASE WHEN a.path[cardinality(a.path)] = 'INTERVIEW_INVITED' THEN date_trunc('day', now()) + interval '2 days 9 hours'
            ELSE now() - (a.days - 7) * interval '1 day' END,
       'Asia/Ho_Chi_Minh', 'ONLINE', 'https://meet.example/demo-' || a.k,
       c.person,
       CASE WHEN a.path[cardinality(a.path)] = 'INTERVIEW_INVITED' THEN 'CONFIRMED' ELSE 'COMPLETED' END
FROM sc_app a JOIN sc_job j ON j.k = a.job JOIN sc_company c ON c.k = j.company
WHERE 'INTERVIEW_INVITED' = ANY (a.path)
ON CONFLICT DO NOTHING;

INSERT INTO recruitment_results (id, application_id, decided_by_user_id, outcome, student_decision, offered_at, responded_at, start_date,
                                 internal_note)
SELECT md5('showcase:result:' || a.k)::uuid, md5('showcase:app:' || a.k)::uuid, md5('showcase:user:' || j.company)::uuid, 'PASS',
       CASE WHEN 'HIRED' = ANY (a.path) THEN 'ACCEPTED' END,
       now() - (a.days - 8) * interval '1 day',
       CASE WHEN 'HIRED' = ANY (a.path) THEN now() - (a.days - 10) * interval '1 day' END,
       (now() - (a.days - 25) * interval '1 day')::date, 'Dữ liệu demo.'
FROM sc_app a JOIN sc_job j ON j.k = a.job
WHERE 'OFFER_PENDING_STUDENT' = ANY (a.path)
ON CONFLICT DO NOTHING;

-- ===== Thực tập =====
-- k (đơn), bắt đầu cách đây (ngày), hoàn thành cách đây (ngày, NULL nếu đang thực tập), trạng thái kế hoạch
CREATE TEMP TABLE sc_placement (k text, student text, started int, completed int, plan text) ON COMMIT DROP;
INSERT INTO sc_placement VALUES
  ('bao-node', 'bao', 36, NULL, 'APPROVED'),
  ('han-node', 'han', 36, NULL, 'APPROVED'),
  ('luc-node', 'luc', 36, NULL, 'APPROVED'),
  ('vy-node', 'vy', 120, 36, 'APPROVED'),
  ('long-node', 'long', 5, NULL, 'PENDING_UIT_REVIEW');

INSERT INTO internship_placements (id, application_id, status, version, expected_start_date, actual_start_date, completed_date,
                                   hired_at, started_at, completed_at, created_at, updated_at)
SELECT md5('showcase:placement:' || k)::uuid, md5('showcase:app:' || k)::uuid,
       CASE WHEN completed IS NULL THEN 'STARTED' ELSE 'COMPLETED' END, CASE WHEN completed IS NULL THEN 2 ELSE 3 END,
       current_date - started, current_date - started, current_date - completed,
       now() - (started + 10) * interval '1 day', now() - started * interval '1 day', now() - completed * interval '1 day',
       now() - (started + 10) * interval '1 day', now() - coalesce(completed, started) * interval '1 day'
FROM sc_placement
ON CONFLICT DO NOTHING;

INSERT INTO internship_placement_history (id, placement_id, command_id, from_status, to_status, actor_type, actor_user_id, effective_date,
                                          note, metadata, created_at)
SELECT md5('showcase:placement-history:' || p.k || ':' || s.to_status)::uuid, md5('showcase:placement:' || p.k)::uuid,
       md5('showcase:placement-command:' || p.k || ':' || s.to_status)::uuid, s.from_status, s.to_status, 'UIT_ADMIN',
       (SELECT id FROM sc_admin), current_date - s.days, NULL, jsonb_build_object('source', 'DEMO_SHOWCASE'),
       now() - s.days * interval '1 day'
FROM sc_placement p
CROSS JOIN LATERAL (VALUES (NULL, 'HIRED', p.started + 10), ('HIRED', 'STARTED', p.started), ('STARTED', 'COMPLETED', p.completed))
    s(from_status, to_status, days)
WHERE s.days IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO internship_plans (id, placement_id, status, version, title, department, company_supervisor_name, company_supervisor_email,
                              objectives, expected_tasks, expected_skills, start_date, end_date, current_submission_no, submitted_at,
                              company_reviewed_at, uit_reviewed_at)
SELECT md5('showcase:plan:' || p.k)::uuid, md5('showcase:placement:' || p.k)::uuid, p.plan, 1,
       'Kế hoạch thực tập Backend Node.js', 'Nhóm Thanh toán', 'Đặng Thu Trang', 'tuyendung@songhan.demo',
       CASE WHEN p.plan = 'APPROVED'
            THEN 'Nắm quy trình phát triển phần mềm của doanh nghiệp; hoàn thành ít nhất hai chức năng của dịch vụ đối soát và viết kiểm thử cho chúng.'
            ELSE 'Học hỏi thêm về công việc lập trình.' END,
       CASE WHEN p.plan = 'APPROVED'
            THEN 'Tuần 1-2: làm quen hệ thống. Tuần 3-6: xây dựng API đối soát. Tuần 7-10: kiểm thử, tối ưu và tài liệu. Tuần 11-12: báo cáo.'
            ELSE 'Làm các việc được giao.' END,
       'Node.js, SQL, kiểm thử API, Git',
       current_date - p.started, current_date - p.started + 83, 1,
       now() - (p.started - 3) * interval '1 day',
       now() - (p.started - 4) * interval '1 day',
       CASE WHEN p.plan = 'APPROVED' THEN now() - (p.started - 5) * interval '1 day' END
FROM sc_placement p
ON CONFLICT DO NOTHING;

INSERT INTO internship_plan_submissions (id, plan_id, submission_no, submitted_by_user_id, snapshot, created_at)
SELECT md5('showcase:plan-submission:' || p.k)::uuid, l.id, 1, md5('showcase:user:' || p.student)::uuid,
       jsonb_build_object('title', l.title, 'department', l.department, 'objectives', l.objectives, 'expectedTasks', l.expected_tasks,
                          'expectedSkills', l.expected_skills, 'startDate', l.start_date::text, 'endDate', l.end_date::text),
       l.submitted_at
FROM sc_placement p JOIN internship_plans l ON l.id = md5('showcase:plan:' || p.k)::uuid
ON CONFLICT DO NOTHING;

-- Nhật ký tuần. (đơn, tuần, nộp trễ?, đã nộp?, trạng thái nếu đã nộp, công việc, kết quả, khó khăn)
-- Bảo: đều đặn và cụ thể; Hân: trung bình, tuần cuối đang chờ doanh nghiệp xem; Lực: trễ, sơ sài, bỏ tuần;
-- Vy: đã hoàn thành 12 tuần.
CREATE TEMP TABLE sc_log (k text, week int, late boolean, submitted boolean, status text, work text, outcomes text, difficulties text)
    ON COMMIT DROP;
INSERT INTO sc_log VALUES
  ('bao-node', 1, false, true, 'COMPANY_CONFIRMED', 'Tìm hiểu kiến trúc dịch vụ thanh toán, cài môi trường, đọc tài liệu API nội bộ và quy trình review code của nhóm', 'Chạy được dự án trên máy, hoàn thành bài tập onboarding', ''),
  ('bao-node', 2, false, true, 'COMPANY_CONFIRMED', 'Thiết kế bảng dữ liệu cho module đối soát, viết migration và dữ liệu mẫu, trao đổi với mentor về chỉ mục', 'Merge 2 pull request, được duyệt thiết kế', ''),
  ('bao-node', 3, false, true, 'COMPANY_CONFIRMED', 'Xây dựng API đối soát giao dịch theo ngày, viết kiểm thử đơn vị và kiểm thử tích hợp với PostgreSQL', 'API chạy đúng trên môi trường staging, coverage 82%', ''),
  ('bao-node', 4, false, true, 'COMPANY_CONFIRMED', 'Tối ưu truy vấn đối soát bằng index và phân trang, đo hiệu năng trước và sau, cập nhật tài liệu', 'Thời gian phản hồi giảm từ 1,2 giây xuống 180ms', ''),
  ('bao-node', 5, false, true, 'COMPANY_CONFIRMED', 'Làm màn hình báo cáo đối soát, thêm bộ lọc và xuất CSV, demo cho nhóm sản phẩm', 'Được góp ý giao diện, đã sửa xong 4/5 góp ý', ''),
  ('han-node', 1, false, true, 'COMPANY_CONFIRMED', 'Cài môi trường, đọc tài liệu dự án và làm quen quy trình Git của nhóm', 'Chạy được dự án', ''),
  ('han-node', 2, false, true, 'COMPANY_CONFIRMED', 'Sửa một số lỗi giao diện nhỏ trong trang quản trị', 'Sửa xong 3 lỗi', 'Chưa quen codebase lớn nên mất nhiều thời gian tìm chỗ cần sửa'),
  ('han-node', 3, true, true, 'COMPANY_CONFIRMED', 'Viết API lấy danh sách giao dịch có phân trang', 'Xong phần backend', ''),
  ('han-node', 4, false, false, NULL, '', '', ''),
  ('han-node', 5, false, true, 'SUBMITTED', 'Viết kiểm thử cho API giao dịch và sửa lỗi theo góp ý review', 'Đã merge', ''),
  ('luc-node', 1, true, true, 'COMPANY_CONFIRMED', 'Học Docker, đọc tài liệu', 'Cài được Docker', 'Máy yếu, Docker chạy chậm và hay bị treo khi build image nên chưa làm được nhiều'),
  ('luc-node', 2, true, true, 'COMPANY_CONFIRMED', 'Học Docker, đọc tài liệu', 'Chưa xong', 'Máy vẫn yếu, chưa build được image của dự án, cần hỗ trợ cấu hình'),
  ('luc-node', 3, false, false, NULL, '', '', ''),
  ('luc-node', 4, true, true, 'COMPANY_CONFIRMED', 'Học docker đọc tài liệu', '', ''),
  ('luc-node', 5, false, false, NULL, '', '', ''),
  ('vy-node', 1, false, true, 'COMPANY_CONFIRMED', 'Làm quen sản phẩm thanh toán, đọc tài liệu nghiệp vụ và chạy bộ kiểm thử hiện có', 'Nắm được luồng thanh toán chính', ''),
  ('vy-node', 2, false, true, 'COMPANY_CONFIRMED', 'Viết test case cho luồng hoàn tiền và tạo dữ liệu kiểm thử bằng SQL', 'Hoàn thành 35 test case, phát hiện 4 lỗi', ''),
  ('vy-node', 3, false, true, 'COMPANY_CONFIRMED', 'Viết kiểm thử tự động cho API hoàn tiền', 'Tự động hoá 20 test case, chạy trong CI', ''),
  ('vy-node', 4, false, true, 'COMPANY_CONFIRMED', 'Sửa lỗi làm tròn số tiền trong API đối soát bằng Node.js, bổ sung kiểm thử hồi quy', 'Lỗi được đóng, không tái diễn', ''),
  ('vy-node', 5, false, true, 'COMPANY_CONFIRMED', 'Xây dựng API xuất báo cáo giao dịch theo tháng', 'Merge 3 pull request', 'Chưa rõ yêu cầu múi giờ, đã hỏi lại nhóm sản phẩm'),
  ('vy-node', 6, false, true, 'COMPANY_CONFIRMED', 'Tối ưu truy vấn báo cáo tháng bằng chỉ mục và truy vấn gộp', 'Thời gian chạy giảm từ 8 giây xuống 0,9 giây', ''),
  ('vy-node', 7, false, true, 'COMPANY_CONFIRMED', 'Viết tài liệu API báo cáo và hướng dẫn cho nhóm hỗ trợ khách hàng', 'Tài liệu được duyệt', ''),
  ('vy-node', 8, true, true, 'COMPANY_CONFIRMED', 'Hỗ trợ kiểm thử đợt phát hành tháng, theo dõi lỗi sau phát hành', 'Phát hành đúng hạn, 1 lỗi nhỏ đã sửa', 'Lịch thi giữa kỳ trùng tuần phát hành nên nộp nhật ký trễ'),
  ('vy-node', 9, false, true, 'COMPANY_CONFIRMED', 'Làm chức năng cảnh báo giao dịch bất thường theo ngưỡng', 'Hoàn thành bản đầu, được review', ''),
  ('vy-node', 10, false, true, 'COMPANY_CONFIRMED', 'Hoàn thiện cảnh báo theo góp ý và viết kiểm thử', 'Chức năng lên production', ''),
  ('vy-node', 11, false, true, 'COMPANY_CONFIRMED', 'Tổng hợp kết quả, viết báo cáo thực tập', 'Hoàn thành bản nháp báo cáo', ''),
  ('vy-node', 12, false, true, 'COMPANY_CONFIRMED', 'Trình bày kết quả thực tập với nhóm và bàn giao công việc', 'Bàn giao đầy đủ tài liệu và mã nguồn', '');

INSERT INTO internship_weekly_logs (id, placement_id, week_number, period_start, period_end, due_date, status, version,
                                    current_submission_no, work_summary, outcomes, difficulties, next_plan, submitted_at,
                                    company_reviewed_at)
SELECT md5('showcase:log:' || d.k || ':' || d.week)::uuid, p.id, d.week,
       p.actual_start_date + 7 * (d.week - 1), p.actual_start_date + 7 * d.week - 1, p.actual_start_date + 7 * d.week + 1,
       coalesce(d.status, 'DRAFT'), CASE WHEN d.status = 'COMPANY_CONFIRMED' THEN 2 ELSE 1 END,
       CASE WHEN d.submitted THEN 1 ELSE 0 END,
       nullif(d.work, ''), nullif(d.outcomes, ''), nullif(d.difficulties, ''),
       CASE WHEN d.submitted THEN 'Tiếp tục công việc theo kế hoạch tuần sau' END,
       CASE WHEN d.submitted THEN (p.actual_start_date + 7 * d.week - 1 + CASE WHEN d.late THEN 4 ELSE 0 END)::timestamp + interval '18 hours' END,
       CASE WHEN d.status = 'COMPANY_CONFIRMED'
            THEN (p.actual_start_date + 7 * d.week - 1 + CASE WHEN d.late THEN 4 ELSE 0 END)::timestamp + interval '32 hours' END
FROM sc_log d JOIN internship_placements p ON p.id = md5('showcase:placement:' || d.k)::uuid
ON CONFLICT DO NOTHING;

INSERT INTO internship_weekly_log_submissions (id, weekly_log_id, submission_no, submitted_by_user_id, snapshot, created_at)
SELECT md5('showcase:log-submission:' || d.k || ':' || d.week)::uuid, l.id, 1, md5('showcase:user:' || p.student)::uuid,
       jsonb_build_object('weekNumber', d.week, 'periodStart', l.period_start::text, 'periodEnd', l.period_end::text,
                          'dueDate', l.due_date::text, 'workSummary', d.work, 'outcomes', d.outcomes, 'difficulties', d.difficulties,
                          'nextPlan', l.next_plan),
       l.submitted_at
FROM sc_log d JOIN sc_placement p ON p.k = d.k JOIN internship_weekly_logs l ON l.id = md5('showcase:log:' || d.k || ':' || d.week)::uuid
WHERE d.submitted
ON CONFLICT DO NOTHING;

INSERT INTO internship_weekly_log_history (id, weekly_log_id, command_id, action, from_status, to_status, actor_type, actor_user_id,
                                           reason_code, note, metadata, created_at)
SELECT md5('showcase:log-history:' || d.k || ':' || d.week || ':' || h.action)::uuid, l.id,
       md5('showcase:log-command:' || d.k || ':' || d.week || ':' || h.action)::uuid, h.action, h.from_status, h.to_status, h.actor,
       CASE WHEN h.actor = 'STUDENT' THEN md5('showcase:user:' || p.student)::uuid ELSE md5('showcase:user:songhan')::uuid END,
       CASE WHEN h.action = 'COMPANY_CONFIRM' THEN 'ACCEPTED' END, NULL,
       jsonb_build_object('placementId', l.placement_id, 'weekNumber', d.week, 'submissionNo', 1),
       CASE WHEN h.action = 'SUBMIT' THEN l.submitted_at ELSE l.company_reviewed_at END
FROM sc_log d JOIN sc_placement p ON p.k = d.k JOIN internship_weekly_logs l ON l.id = md5('showcase:log:' || d.k || ':' || d.week)::uuid
CROSS JOIN LATERAL (VALUES ('SUBMIT', 'DRAFT', 'SUBMITTED', 'STUDENT'),
                           ('COMPANY_CONFIRM', 'SUBMITTED', 'COMPANY_CONFIRMED', 'COMPANY')) h(action, from_status, to_status, actor)
WHERE d.submitted AND (h.action = 'SUBMIT' OR d.status = 'COMPANY_CONFIRMED')
ON CONFLICT DO NOTHING;

-- Đánh giá cuối kỳ của Kiều Thanh Vy (cả hai phía), để demo tóm tắt đánh giá.
INSERT INTO internship_evaluations (id, placement_id, respondent_role, submitted_by_user_id, command_id, work_quality_rating,
                                   collaboration_rating, professionalism_rating, overall_rating, recommendation, strengths,
                                   improvements, created_at)
VALUES
  (md5('showcase:evaluation:vy:company')::uuid, md5('showcase:placement:vy-node')::uuid, 'COMPANY', md5('showcase:user:songhan')::uuid,
   md5('showcase:evaluation-command:vy:company')::uuid, 5, 4, 5, 5, true,
   'Vy chủ động, kiểm thử rất kỹ và viết tài liệu rõ ràng. Chức năng cảnh báo giao dịch bất thường do Vy làm đã lên production và chạy ổn định. Biết hỏi lại khi yêu cầu chưa rõ.',
   'Nên mạnh dạn trình bày ý kiến trong buổi họp nhóm hơn và ước lượng thời gian sát hơn khi nhận việc lớn.',
   now() - interval '34 days'),
  (md5('showcase:evaluation:vy:student')::uuid, md5('showcase:placement:vy-node')::uuid, 'STUDENT', md5('showcase:user:vy')::uuid,
   md5('showcase:evaluation-command:vy:student')::uuid, 4, 5, 4, 4, true,
   'Mentor hướng dẫn tận tình, được làm việc với hệ thống thật và tham gia đầy đủ quy trình review, phát hành.',
   'Tuần đầu tài liệu môi trường còn thiếu nên mất thời gian cài đặt; mong có thêm buổi chia sẻ kỹ thuật định kỳ.',
   now() - interval '33 days')
ON CONFLICT DO NOTHING;

-- ===== Hành vi xem tin (cho mô hình xếp hạng), chỉ thêm một lần =====
INSERT INTO job_interaction_events (student_profile_id, job_post_id, event_type, source, position, model_version, created_at)
SELECT md5('showcase:student:' || s.k)::uuid, md5('showcase:job:' || j.k)::uuid, e.event_type, e.source,
       CASE WHEN e.source = 'RECOMMENDATIONS' THEN j.rank END, NULL,
       now() - (j.rank + 1) * interval '1 day' + e.minutes * interval '1 minute'
FROM (VALUES ('quan'), ('anh'), ('tung'), ('thao')) s(k)
CROSS JOIN (SELECT k, row_number() OVER (ORDER BY k) - 1 rank FROM sc_job WHERE status = 'RECRUITING') j
CROSS JOIN LATERAL (VALUES ('IMPRESSION', 'RECOMMENDATIONS', 0), ('IMPRESSION', 'JOB_LIST', 30), ('VIEW', 'JOB_LIST', 31)) e(event_type, source, minutes)
WHERE (e.event_type = 'IMPRESSION' OR EXISTS (SELECT 1 FROM sc_app a WHERE a.student = s.k AND a.job = j.k))
  AND NOT EXISTS (SELECT 1 FROM job_interaction_events x WHERE x.student_profile_id = md5('showcase:student:' || s.k)::uuid);

-- ===== Thông báo =====
INSERT INTO notifications (id, recipient_user_id, type, title, body, resource_type, resource_id, deep_link, dedupe_key)
VALUES
  (md5('showcase:notification:tung-offer')::uuid, md5('showcase:user:tung')::uuid, 'OFFER_AVAILABLE', 'Bạn có kết quả tuyển dụng mới',
   'Vui lòng xem và phản hồi offer cho vị trí Thực tập sinh Phân tích dữ liệu.', 'APPLICATION', md5('showcase:app:tung-data')::uuid,
   '/applications/' || md5('showcase:app:tung-data')::uuid, 'showcase:tung-data:offer'),
  (md5('showcase:notification:songhan-received')::uuid, md5('showcase:user:songhan')::uuid, 'APPLICATION_RECEIVED',
   'Có hồ sơ ứng viên mới', 'Thực tập sinh Java Backend có 3 hồ sơ đang chờ doanh nghiệp xem.', 'APPLICATION',
   md5('showcase:app:quan-backend')::uuid, '/company/candidates/' || md5('showcase:app:quan-backend')::uuid,
   'showcase:quan-backend:received')
ON CONFLICT DO NOTHING;

COMMIT;
