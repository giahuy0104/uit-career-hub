package vn.edu.uit.careerhub.service;

import java.text.Normalizer;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Checks on a job post that need no AI: missing parts, dates, contact details outside the platform, money asked
 * from students, "easy job, high pay" wording, and near copies of the company's other posts. Pure functions, so
 * every rule is unit tested and can be quoted in the report. The result only advises UIT; it never blocks a post.
 */
final class JobPostChecks {
    static final int SHORT_DESCRIPTION = 200;
    static final int SHORT_REQUIREMENTS = 80;
    static final int MANY_POSITIONS = 30;
    static final double DUPLICATE_JACCARD = 0.8;

    private static final Pattern EMAIL = Pattern.compile("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}");
    private static final Pattern PHONE = Pattern.compile("(?<!\\d)(?:\\+?84|0)(?:[\\s.-]?\\d){8,10}(?!\\d)");
    private static final Pattern CHAT_APP = Pattern.compile("\\b(zalo|telegram|facebook|fb\\.com|messenger|whatsapp|viber)\\b");
    /** Asking students for money is the most common internship scam; matched on text without diacritics. */
    private static final Pattern PAYMENT = Pattern.compile(
            "\\b(dat coc|nop tien|nop phi|chuyen khoan|le phi|phi ho so|phi dao tao|phi dang ky|phi giu cho|mua khoa hoc|ky quy)\\b");
    private static final Pattern TOO_GOOD = Pattern.compile(
            "\\b(viec nhe luong cao|thu nhap khung|kiem tien online|lam tai nha luong cao|khong can kinh nghiem luong cao|da cap|"
                    + "cong tac vien online|hoa hong khung)\\b");
    private static final Pattern WORD = Pattern.compile("\\w+", Pattern.UNICODE_CHARACTER_CLASS);

    /** Another post by the same company, to spot copies. */
    record OtherPost(String id, String title, String text) {}

    private JobPostChecks() {}

    static List<Map<String, Object>> run(Map<String, Object> job, List<OtherPost> others, LocalDate today) {
        List<Map<String, Object>> checks = new ArrayList<>();
        String description = text(job.get("description"));
        String requirements = text(job.get("requirements"));
        String benefits = text(job.get("benefits"));
        String all = String.join("\n", text(job.get("title")), description, requirements, benefits);
        String plain = plain(all);

        if (list(job.get("skills")).isEmpty()) add(checks, "MISSING_SKILLS", "MEDIUM", "Tin chưa gắn kỹ năng nên sinh viên khó tìm và hệ thống không gợi ý được.");
        if (list(job.get("categories")).isEmpty()) add(checks, "MISSING_CATEGORY", "LOW", "Tin chưa chọn nhóm ngành.");
        if (description.length() < SHORT_DESCRIPTION) add(checks, "SHORT_DESCRIPTION", "MEDIUM",
                "Mô tả công việc ngắn (" + description.length() + " ký tự), chưa rõ sinh viên sẽ làm gì.");
        if (requirements.length() < SHORT_REQUIREMENTS) add(checks, "SHORT_REQUIREMENTS", "MEDIUM",
                "Yêu cầu ứng viên ngắn (" + requirements.length() + " ký tự).");
        if (benefits.isEmpty()) add(checks, "MISSING_BENEFITS", "LOW", "Tin chưa nêu quyền lợi (trợ cấp, mentor, môi trường).");

        Object deadline = job.get("deadline");
        if (deadline != null) {
            long days = ChronoUnit.DAYS.between(today, LocalDate.parse(deadline.toString().substring(0, 10)));
            if (days < 0) add(checks, "DEADLINE_PASSED", "HIGH", "Hạn nộp đã qua " + (-days) + " ngày.");
            else if (days < 7) add(checks, "DEADLINE_SOON", "MEDIUM", "Hạn nộp chỉ còn " + days + " ngày sau khi duyệt.");
            else if (days > 180) add(checks, "DEADLINE_FAR", "LOW", "Hạn nộp còn hơn 6 tháng (" + days + " ngày).");
        }
        Object positions = job.get("positions");
        if (positions instanceof Number count && count.intValue() > MANY_POSITIONS) {
            add(checks, "MANY_POSITIONS", "MEDIUM", "Tuyển " + count.intValue() + " vị trí, nhiều bất thường với một tin thực tập.");
        }

        List<String> contacts = new ArrayList<>();
        collect(EMAIL.matcher(all), contacts);
        collect(PHONE.matcher(all), contacts);
        collect(CHAT_APP.matcher(all.toLowerCase(Locale.ROOT)), contacts);
        if (!contacts.isEmpty()) add(checks, "OUTSIDE_CONTACT", "MEDIUM",
                "Tin mời liên hệ ngoài hệ thống: " + String.join(", ", contacts.stream().distinct().limit(4).toList())
                        + ". Sinh viên nên ứng tuyển qua UIT Career Hub.");
        List<String> payment = new ArrayList<>();
        collect(PAYMENT.matcher(plain), payment);
        if (!payment.isEmpty()) add(checks, "PAYMENT_REQUEST", "HIGH",
                "Có dấu hiệu thu tiền của sinh viên (" + String.join(", ", payment.stream().distinct().toList()) + ").");
        List<String> tooGood = new ArrayList<>();
        collect(TOO_GOOD.matcher(plain), tooGood);
        if (!tooGood.isEmpty()) add(checks, "TOO_GOOD_TO_BE_TRUE", "HIGH",
                "Lời mời kiểu \"" + String.join("\", \"", tooGood.stream().distinct().toList()) + "\" hay gặp ở tin lừa đảo.");

        Set<String> words = words(description + " " + requirements);
        for (OtherPost other : others) {
            double similarity = jaccard(words, words(other.text()));
            if (similarity >= DUPLICATE_JACCARD) {
                Map<String, Object> check = add(checks, "NEAR_DUPLICATE", "LOW",
                        "Nội dung gần giống tin \"" + other.title() + "\" của cùng doanh nghiệp (" + Math.round(similarity * 100) + "% từ trùng).");
                check.put("relatedJobId", other.id());
                break;
            }
        }
        checks.sort((a, b) -> Integer.compare(rank(a.get("severity").toString()), rank(b.get("severity").toString())));
        return checks;
    }

    /** Lower case, no diacritics, đ -> d: "Đặt cọc" and "dat coc" both match. */
    static String plain(String value) {
        String decomposed = Normalizer.normalize(value.toLowerCase(Locale.ROOT).replace('đ', 'd'), Normalizer.Form.NFD);
        return decomposed.replaceAll("\\p{M}+", "");
    }

    static double jaccard(Set<String> a, Set<String> b) {
        if (a.isEmpty() || b.isEmpty()) return 0;
        Set<String> both = new HashSet<>(a);
        both.retainAll(b);
        return (double) both.size() / (a.size() + b.size() - both.size());
    }

    static Set<String> words(String value) {
        Set<String> result = new HashSet<>();
        Matcher matcher = WORD.matcher(value.toLowerCase(Locale.ROOT));
        while (matcher.find()) result.add(matcher.group());
        return result;
    }

    private static Map<String, Object> add(List<Map<String, Object>> checks, String code, String severity, String message) {
        Map<String, Object> check = new LinkedHashMap<>();
        check.put("code", code);
        check.put("severity", severity);
        check.put("message", message);
        checks.add(check);
        return check;
    }

    private static void collect(Matcher matcher, List<String> found) { while (matcher.find()) found.add(matcher.group().strip()); }

    private static int rank(String severity) { return switch (severity) { case "HIGH" -> 0; case "MEDIUM" -> 1; default -> 2; }; }

    private static String text(Object value) { return value == null ? "" : value.toString().strip(); }

    private static List<?> list(Object value) { return value instanceof List<?> items ? items : List.of(); }
}
