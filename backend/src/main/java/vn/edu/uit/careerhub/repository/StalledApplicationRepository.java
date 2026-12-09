package vn.edu.uit.careerhub.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import vn.edu.uit.careerhub.ml.StalledApplicationFeatures.Waiting;

/**
 * Applications waiting on the company (forwarded or opened, no decision yet) with what UIT can see about the
 * company: its backlog, how it answered applications forwarded in the last 180 days, and when it last acted.
 */
@Repository
public class StalledApplicationRepository {
    private final JdbcClient database;

    public StalledApplicationRepository(JdbcClient database) { this.database = database; }

    public List<WaitingApplication> waiting() {
        return database.sql("""
          WITH forwarded AS (
            SELECT j.company_id,f.created_at forwarded_at,
              (SELECT min(h.created_at) FROM application_status_history h WHERE h.application_id=f.application_id
                 AND h.actor_type='COMPANY' AND h.to_status<>'COMPANY_REVIEWING' AND h.created_at>=f.created_at) answered_at
            FROM application_status_history f
            JOIN applications a ON a.id=f.application_id JOIN job_posts j ON j.id=a.job_post_id
            WHERE f.to_status='FORWARDED_TO_COMPANY' AND f.created_at>now()-interval '180 days'
          ), history AS (
            SELECT company_id,
              count(*) FILTER (WHERE answered_at IS NOT NULL OR forwarded_at<now()-interval '14 days') past,
              count(answered_at) answered,
              percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM answered_at-forwarded_at)/86400)::float8 median_days,
              count(*) FILTER (WHERE (answered_at IS NULL AND forwarded_at<now()-interval '14 days')
                OR answered_at-forwarded_at>interval '14 days') slow
            FROM forwarded GROUP BY company_id
          ), last_action AS (
            SELECT j.company_id,max(h.created_at) at FROM application_status_history h
            JOIN applications a ON a.id=h.application_id JOIN job_posts j ON j.id=a.job_post_id
            WHERE h.actor_type='COMPANY' GROUP BY j.company_id
          ), waiting AS (
            SELECT a.id,a.status,j.company_id,j.title,j.positions,j.deadline,sp.full_name,sp.student_code,
              COALESCE((SELECT max(h.created_at) FROM application_status_history h WHERE h.application_id=a.id
                AND h.to_status='FORWARDED_TO_COMPANY'),a.last_transition_at) forwarded_at
            FROM applications a JOIN job_posts j ON j.id=a.job_post_id JOIN student_profiles sp ON sp.id=a.student_profile_id
            WHERE a.status IN ('FORWARDED_TO_COMPANY','COMPANY_REVIEWING')
          )
          SELECT w.*,c.name company,
            (extract(epoch FROM now()-w.forwarded_at)/86400)::float8 days_waiting,
            count(*) OVER (PARTITION BY w.company_id) company_waiting,
            COALESCE(h.past,0) past,COALESCE(h.answered,0) answered,h.median_days,COALESCE(h.slow,0) slow,
            (extract(epoch FROM now()-l.at)/86400)::float8 since_action,
            w.deadline-(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date to_deadline
          FROM waiting w JOIN companies c ON c.id=w.company_id
          LEFT JOIN history h ON h.company_id=w.company_id LEFT JOIN last_action l ON l.company_id=w.company_id
          """).query((row, n) -> new WaitingApplication(row.getObject("id", UUID.class), row.getString("full_name"),
                row.getString("student_code"), row.getObject("company_id", UUID.class), row.getString("company"), row.getString("title"),
                row.getString("status"), new Waiting(row.getDouble("days_waiting"), "COMPANY_REVIEWING".equals(row.getString("status")),
                row.getInt("company_waiting"), row.getInt("past"), row.getInt("answered"), (Double) row.getObject("median_days", Double.class),
                row.getInt("slow"), (Double) row.getObject("since_action", Double.class), row.getDouble("to_deadline"), row.getInt("positions"))))
                .list();
    }

    public record WaitingApplication(UUID applicationId, String studentName, String studentCode, UUID companyId, String company,
            String jobTitle, String status, Waiting waiting) {}
}
