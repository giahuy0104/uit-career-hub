package vn.edu.uit.careerhub.repository;

import java.sql.Date;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import vn.edu.uit.careerhub.dto.PageResult;
import vn.edu.uit.careerhub.dto.request.JobDraftRequest;
import vn.edu.uit.careerhub.entity.LockedJob;
import vn.edu.uit.careerhub.enums.JobStatus;
import vn.edu.uit.careerhub.enums.OpportunityType;
import vn.edu.uit.careerhub.enums.WorkMode;
import vn.edu.uit.careerhub.util.JsonSupport;

@Repository
public class JobRepository {
    private static final String JOB_SELECT = """
        SELECT (jsonb_build_object(
          'id',j.id,
          'company',jsonb_build_object('id',c.id,'code',c.code,'name',c.name,'industry',c.industry,'partnerStatus',c.partner_status),
          'title',j.title,'opportunityType',j.opportunity_type,'workMode',j.work_mode,'location',j.location,
          'description',j.description,'requirements',j.requirements,'benefits',j.benefits,'positions',j.positions,
          'deadline',to_char(j.deadline,'YYYY-MM-DD'),'status',j.status,'version',j.version,
          'categories',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',cat.id,'code',cat.code,'name',cat.name) ORDER BY cat.name)
            FROM job_post_categories jpc JOIN categories cat ON cat.id=jpc.category_id WHERE jpc.job_post_id=j.id),'[]'::jsonb),
          'skills',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',s.id,'slug',s.slug,'name',s.name,'isRequired',jps.is_required) ORDER BY s.name)
            FROM job_post_skills jps JOIN skills s ON s.id=jps.skill_id WHERE jps.job_post_id=j.id),'[]'::jsonb),
          'latestReview',(SELECT jsonb_build_object('reasonCode',h.reason_code,'note',h.note,'createdAt',h.created_at)
            FROM job_post_status_history h WHERE h.job_post_id=j.id AND h.to_status IN ('REVISION_REQUIRED','REJECTED') ORDER BY h.created_at DESC LIMIT 1),
          'submittedAt',j.submitted_at,'reviewedAt',j.reviewed_at,'createdAt',j.created_at,'updatedAt',j.updated_at
        ))::text AS data
        FROM job_posts j JOIN companies c ON c.id=j.company_id
        """;

    private final JdbcClient database;
    private final JsonSupport json;
    public JobRepository(JdbcClient database, JsonSupport json) { this.database=database; this.json=json; }

    public Optional<Map<String,Object>> findById(UUID id) { return one(JOB_SELECT+" WHERE j.id=:id", "id", id); }

    /** Jobs the student opened, clicked from recommendations or applied to in the last {@code days}, most recent first. */
    public List<UUID> interestJobIds(UUID studentProfileId, int days, int limit) {
        return database.sql("""
            SELECT job_post_id FROM (
              SELECT job_post_id,max(created_at) at FROM job_interaction_events
              WHERE student_profile_id=:id AND event_type IN ('VIEW','RECOMMENDATION_CLICK') AND created_at>now()-make_interval(days=>:days)
              GROUP BY job_post_id
              UNION ALL
              SELECT job_post_id,max(submitted_at) at FROM applications WHERE student_profile_id=:id GROUP BY job_post_id
            ) interest GROUP BY job_post_id ORDER BY max(at) DESC NULLS LAST LIMIT :limit
            """).param("id",studentProfileId).param("days",days).param("limit",limit).query(UUID.class).list();
    }

    /** Submitted posts of any company from the last year (id, title, company, status, description, requirements). */
    public List<Map<String,Object>> duplicateCandidates(UUID excludeId, int limit) {
        return database.sql("""
            SELECT j.id,j.title,c.name company,j.company_id,j.status,coalesce(j.description,'') description,
              coalesce(j.requirements,'') requirements FROM job_posts j JOIN companies c ON c.id=j.company_id
            WHERE j.id<>:exclude AND j.status<>'DRAFT' AND j.created_at>now()-interval '365 days'
            ORDER BY j.created_at DESC LIMIT :limit
            """).param("exclude",excludeId).param("limit",limit).query((row,n)->{
                Map<String,Object> item=new LinkedHashMap<>();
                item.put("id",row.getObject("id",UUID.class));
                item.put("title",row.getString("title"));
                item.put("company",row.getString("company"));
                item.put("companyId",row.getObject("company_id",UUID.class));
                item.put("status",row.getString("status"));
                item.put("description",row.getString("description"));
                item.put("requirements",row.getString("requirements"));
                return item;
            }).list();
    }

    /** The company's other submitted posts (id, title, description + requirements), newest first, to spot copies. */
    public List<String[]> otherCompanyPosts(UUID companyId, UUID excludeId) {
        return database.sql("""
            SELECT id,title,coalesce(description,'')||' '||coalesce(requirements,'') body FROM job_posts
            WHERE company_id=:company AND id<>:exclude AND status<>'DRAFT' ORDER BY created_at DESC LIMIT 50
            """).param("company",companyId).param("exclude",excludeId)
            .query((row,n)->new String[]{row.getString("id"),row.getString("title"),row.getString("body")}).list();
    }
    /** Names of the given skills, for prompts. */
    public List<String> skillNames(List<UUID> ids) {
        if (ids == null || ids.isEmpty()) return List.of();
        return database.sql("SELECT name FROM skills WHERE id IN (:ids) ORDER BY name").param("ids", ids).query(String.class).list();
    }
    public Optional<Map<String,Object>> findRecruiting(UUID id) {
        return one(JOB_SELECT+" WHERE j.id=:id AND j.status='RECRUITING' AND j.deadline>=current_date AND c.partner_status='ACTIVE'", "id", id);
    }

    public PageResult listCompany(UUID companyId,int page,int pageSize,JobStatus status) {
        String where=" WHERE j.company_id=:companyId"+(status==null?"":" AND j.status=:status");
        JdbcClient.StatementSpec count=database.sql("SELECT count(*) FROM job_posts j"+where).param("companyId",companyId);
        JdbcClient.StatementSpec items=database.sql(JOB_SELECT+where+" ORDER BY j.updated_at DESC LIMIT :limit OFFSET :offset")
                .param("companyId",companyId).param("limit",pageSize).param("offset",(page-1)*pageSize);
        if(status!=null){count=count.param("status",status.name());items=items.param("status",status.name());}
        return new PageResult(items.query(String.class).list().stream().map(json::object).toList(),count.query(Long.class).single());
    }

    public PageResult reviewQueue(int page,int pageSize) {
        long total=database.sql("SELECT count(*) FROM job_posts WHERE status='PENDING_UIT_REVIEW'").query(Long.class).single();
        List<Map<String,Object>> items=database.sql(JOB_SELECT+" WHERE j.status='PENDING_UIT_REVIEW' ORDER BY j.submitted_at,j.created_at LIMIT :limit OFFSET :offset")
                .param("limit",pageSize).param("offset",(page-1)*pageSize).query(String.class).list().stream().map(json::object).toList();
        return new PageResult(items,total);
    }

    public PageResult recruiting(int page,int pageSize,String query,String category,UUID companyId,WorkMode workMode,OpportunityType opportunityType) {
        StringBuilder where=new StringBuilder(" WHERE j.status='RECRUITING' AND j.deadline>=current_date AND c.partner_status='ACTIVE'");
        if(query!=null&&!query.isBlank()) where.append(" AND (j.title ILIKE :query OR c.name ILIKE :query OR EXISTS(SELECT 1 FROM job_post_skills x JOIN skills s ON s.id=x.skill_id WHERE x.job_post_id=j.id AND s.name ILIKE :query))");
        if(category!=null&&!category.isBlank()) where.append(" AND EXISTS(SELECT 1 FROM job_post_categories x JOIN categories cat ON cat.id=x.category_id WHERE x.job_post_id=j.id AND (cat.code=:category OR cat.id::text=:category))");
        if(companyId!=null) where.append(" AND j.company_id=:companyId");
        if(workMode!=null) where.append(" AND j.work_mode=:workMode");
        if(opportunityType!=null) where.append(" AND j.opportunity_type=:opportunityType");
        JdbcClient.StatementSpec count=database.sql("SELECT count(*) FROM job_posts j JOIN companies c ON c.id=j.company_id"+where);
        JdbcClient.StatementSpec items=database.sql(JOB_SELECT+where+" ORDER BY j.reviewed_at DESC NULLS LAST,j.created_at DESC LIMIT :limit OFFSET :offset")
                .param("limit",pageSize).param("offset",(page-1)*pageSize);
        if(query!=null&&!query.isBlank()){count=count.param("query","%"+query.strip()+"%");items=items.param("query","%"+query.strip()+"%");}
        if(category!=null&&!category.isBlank()){count=count.param("category",category.strip());items=items.param("category",category.strip());}
        if(companyId!=null){count=count.param("companyId",companyId);items=items.param("companyId",companyId);}
        if(workMode!=null){count=count.param("workMode",workMode.name());items=items.param("workMode",workMode.name());}
        if(opportunityType!=null){count=count.param("opportunityType",opportunityType.name());items=items.param("opportunityType",opportunityType.name());}
        return new PageResult(items.query(String.class).list().stream().map(json::object).toList(),count.query(Long.class).single());
    }

    /** Open jobs the student has no application for. shortcut: newest 200 only; rank in SQL if there are ever more open jobs. */
    public List<Map<String,Object>> recruitingNotAppliedBy(UUID studentProfileId) {
        return database.sql(JOB_SELECT+"""
             WHERE j.status='RECRUITING' AND j.deadline>=current_date AND c.partner_status='ACTIVE'
              AND NOT EXISTS(SELECT 1 FROM applications a WHERE a.job_post_id=j.id AND a.student_profile_id=:studentId)
            ORDER BY j.reviewed_at DESC NULLS LAST,j.created_at DESC LIMIT 200
            """).param("studentId",studentProfileId).query(String.class).list().stream().map(json::object).toList();
    }

    /** Applications to each company's jobs in the last 30 days (popularity feature). */
    public Map<UUID,Long> companyApplications30d() {
        Map<UUID,Long> result=new java.util.HashMap<>();
        database.sql("""
            SELECT j.company_id,count(*) n FROM applications a JOIN job_posts j ON j.id=a.job_post_id
            WHERE a.submitted_at>=now()-interval '30 days' GROUP BY j.company_id
            """).query((row,n)->result.put(row.getObject("company_id",UUID.class),row.getLong("n"))).list();
        return result;
    }

    /** First recommendation impression of each (student, job) and whether the student applied within 14 days. */
    public List<Impression> impressions() {
        return database.sql("""
            SELECT e.student_profile_id,e.job_post_id,min(e.created_at) seen_at,
              EXISTS(SELECT 1 FROM applications a WHERE a.student_profile_id=e.student_profile_id AND a.job_post_id=e.job_post_id
                AND a.submitted_at BETWEEN min(e.created_at) AND min(e.created_at)+interval '14 days') applied
            FROM job_interaction_events e WHERE e.event_type='IMPRESSION' AND e.source='RECOMMENDATIONS'
            GROUP BY e.student_profile_id,e.job_post_id ORDER BY e.student_profile_id,seen_at
            """).query((row,n)->new Impression(row.getObject("student_profile_id",UUID.class),row.getObject("job_post_id",UUID.class),
                row.getObject("seen_at",java.time.OffsetDateTime.class),row.getBoolean("applied"))).list();
    }

    public record Impression(UUID studentProfileId,UUID jobId,java.time.OffsetDateTime seenAt,boolean applied) {}

    /** Applications to the company in the 30 days before a moment. */
    public long companyApplicationsBefore(UUID companyId,java.time.OffsetDateTime moment) {
        return database.sql("""
            SELECT count(*) FROM applications a JOIN job_posts j ON j.id=a.job_post_id
            WHERE j.company_id=:companyId AND a.submitted_at BETWEEN CAST(:moment AS timestamptz)-interval '30 days' AND CAST(:moment AS timestamptz)
            """).param("companyId",companyId).param("moment",moment).query(Long.class).single();
    }

    /** Category ids of every job the student applied to before a moment (history feature at that time). */
    public List<Set<String>> applicationCategoriesBefore(UUID studentProfileId,java.time.OffsetDateTime moment) {
        Map<UUID,Set<String>> byApplication=new java.util.LinkedHashMap<>();
        database.sql("""
            SELECT a.id,jpc.category_id FROM applications a LEFT JOIN job_post_categories jpc ON jpc.job_post_id=a.job_post_id
            WHERE a.student_profile_id=:id AND a.submitted_at<CAST(:moment AS timestamptz)
            """).param("id",studentProfileId).param("moment",moment).query((row,n)->{
                Set<String> categories=byApplication.computeIfAbsent(row.getObject("id",UUID.class),k->new LinkedHashSet<>());
                UUID category=row.getObject("category_id",UUID.class);
                if(category!=null) categories.add(category.toString());
                return true;
            }).list();
        return new ArrayList<>(byApplication.values());
    }

    /** Category ids of every job the student applied to (history feature). */
    public List<Set<String>> applicationCategories(UUID studentProfileId) {
        Map<UUID,Set<String>> byApplication=new java.util.LinkedHashMap<>();
        database.sql("""
            SELECT a.id,jpc.category_id FROM applications a LEFT JOIN job_post_categories jpc ON jpc.job_post_id=a.job_post_id
            WHERE a.student_profile_id=:id
            """).param("id",studentProfileId).query((row,n)->{
                Set<String> categories=byApplication.computeIfAbsent(row.getObject("id",UUID.class),k->new LinkedHashSet<>());
                UUID category=row.getObject("category_id",UUID.class);
                if(category!=null) categories.add(category.toString());
                return true;
            }).list();
        return new ArrayList<>(byApplication.values());
    }

    public int recordEvent(UUID studentProfileId,UUID jobId,String type,String source,Integer position,String modelVersion) {
        return database.sql("""
            INSERT INTO job_interaction_events(student_profile_id,job_post_id,event_type,source,position,model_version)
            SELECT :studentId,j.id,:type,:source,:position,:modelVersion FROM job_posts j WHERE j.id=:jobId AND j.status='RECRUITING'
            """).param("studentId",studentProfileId).param("jobId",jobId).param("type",type).param("source",source)
                .param("position",position,java.sql.Types.INTEGER).param("modelVersion",modelVersion,java.sql.Types.VARCHAR).update();
    }

    public String companyStatus(UUID companyId) {
        return database.sql("SELECT partner_status FROM companies WHERE id=:id FOR SHARE").param("id",companyId).query(String.class).optional().orElse(null);
    }

    public UUID createDraft(UUID companyId,UUID userId,JobDraftRequest input) {
        return database.sql("""
            INSERT INTO job_posts(company_id,created_by_user_id,title,opportunity_type,work_mode,location,description,requirements,benefits,positions,deadline,status)
            VALUES(:companyId,:userId,:title,:opportunityType,:workMode,:location,:description,:requirements,:benefits,:positions,:deadline,'DRAFT') RETURNING id
            """).param("companyId",companyId).param("userId",userId).param("title",input.title().strip())
                .param("opportunityType",input.opportunityType().name()).param("workMode",input.workMode().name())
                .param("location",input.location().strip()).param("description",input.description().strip())
                .param("requirements",input.requirements().strip()).param("benefits",blankToNull(input.benefits()))
                .param("positions",input.positions()).param("deadline",Date.valueOf(input.deadline())).query(UUID.class).single();
    }

    public void updateDraft(UUID jobId,JobDraftRequest input) {
        database.sql("""
            UPDATE job_posts SET title=:title,opportunity_type=:opportunityType,work_mode=:workMode,location=:location,
              description=:description,requirements=:requirements,benefits=:benefits,positions=:positions,deadline=:deadline,version=version+1 WHERE id=:id
            """).param("id",jobId).param("title",input.title().strip()).param("opportunityType",input.opportunityType().name())
                .param("workMode",input.workMode().name()).param("location",input.location().strip())
                .param("description",input.description().strip()).param("requirements",input.requirements().strip())
                .param("benefits",blankToNull(input.benefits())).param("positions",input.positions())
                .param("deadline",Date.valueOf(input.deadline())).update();
    }

    public boolean referencesValid(String table,List<UUID> ids) {
        Set<UUID> unique=new LinkedHashSet<>(ids); if(unique.isEmpty()) return true;
        String placeholders=String.join(",",java.util.Collections.nCopies(unique.size(),"?"));
        List<Object> params=new ArrayList<>(unique);
        Long count=database.sql("SELECT count(*) FROM "+table+" WHERE is_active=true AND id IN ("+placeholders+")")
                .params(params).query(Long.class).single();
        return count==unique.size();
    }

    public void replaceReferences(UUID jobId,JobDraftRequest input) {
        database.sql("DELETE FROM job_post_categories WHERE job_post_id=:id").param("id",jobId).update();
        database.sql("DELETE FROM job_post_skills WHERE job_post_id=:id").param("id",jobId).update();
        for(UUID category:new LinkedHashSet<>(input.categoryIds())) database.sql("INSERT INTO job_post_categories(job_post_id,category_id) VALUES(:jobId,:id)").param("jobId",jobId).param("id",category).update();
        for(UUID skill:new LinkedHashSet<>(input.skillIds())) database.sql("INSERT INTO job_post_skills(job_post_id,skill_id) VALUES(:jobId,:id)").param("jobId",jobId).param("id",skill).update();
    }

    public Optional<LockedJob> lock(UUID id) {
        return database.sql("SELECT j.id,j.company_id,j.status,j.version,j.deadline,c.partner_status FROM job_posts j JOIN companies c ON c.id=j.company_id WHERE j.id=:id FOR UPDATE OF j")
                .param("id",id).query((r,n)->new LockedJob(r.getObject("id",UUID.class),r.getObject("company_id",UUID.class),
                        JobStatus.valueOf(r.getString("status")),r.getInt("version"),r.getDate("deadline").toLocalDate(),r.getString("partner_status"))).optional();
    }
    public boolean commandExists(UUID jobId,UUID commandId) {
        return database.sql("SELECT count(*) FROM job_post_status_history WHERE job_post_id=:jobId AND command_id=:commandId")
                .param("jobId",jobId).param("commandId",commandId).query(Long.class).single()>0;
    }
    public void addHistory(UUID jobId,UUID commandId,String from,String to,String actor,UUID actorId,String reasonCode,String note) {
        database.sql("""
          INSERT INTO job_post_status_history(job_post_id,command_id,from_status,to_status,actor_type,actor_user_id,reason_code,note)
          VALUES(:jobId,:commandId,:fromStatus,:toStatus,:actorType,:actorId,:reasonCode,:note)
          """).param("jobId",jobId).param("commandId",commandId).param("fromStatus",from).param("toStatus",to)
                .param("actorType",actor).param("actorId",actorId).param("reasonCode",reasonCode).param("note",note).update();
    }
    public void submit(UUID id) { database.sql("UPDATE job_posts SET status='PENDING_UIT_REVIEW',version=version+1,submitted_at=now(),reviewed_at=NULL,reviewed_by_user_id=NULL WHERE id=:id").param("id",id).update(); }
    public void review(UUID id,JobStatus status,UUID reviewer) { database.sql("UPDATE job_posts SET status=:status,version=version+1,reviewed_by_user_id=:reviewer,reviewed_at=now() WHERE id=:id").param("status",status.name()).param("reviewer",reviewer).param("id",id).update(); }

    private Optional<Map<String,Object>> one(String sql,String name,Object value){return database.sql(sql).param(name,value).query(String.class).optional().map(json::object);}
    private String blankToNull(String value){return value==null||value.isBlank()?null:value.strip();}

    public void notifyUitOfSubmission(UUID jobId,UUID commandId,String title,String company){
        database.sql("""
          INSERT INTO notifications(recipient_user_id,type,title,body,resource_type,resource_id,deep_link,dedupe_key,payload)
          SELECT u.id,'JOB_PENDING_UIT_REVIEW','Có tin tuyển dụng mới cần duyệt',:company||' đã gửi tin "'||:title||'".','JOB_POST',:jobId,
            '/uit/jobs/review','job:'||CAST(:jobId AS text)||':submit:'||CAST(:commandId AS text)||':'||CAST(u.id AS text),
            jsonb_build_object('jobId',CAST(:jobId AS text),'commandId',CAST(:commandId AS text))
          FROM users u WHERE u.role='UIT_ADMIN' AND u.status='ACTIVE' ON CONFLICT(dedupe_key) DO NOTHING
          """).param("company",company).param("title",title).param("jobId",jobId).param("commandId",commandId).update();
    }

    public void notifyCompanyOfReview(UUID companyId,UUID jobId,UUID commandId,String type,String title,String body,String decision){
        database.sql("""
          INSERT INTO notifications(recipient_user_id,type,title,body,resource_type,resource_id,deep_link,dedupe_key,payload)
          SELECT u.id,:type,:title,:body,'JOB_POST',:jobId,'/company/jobs/'||CAST(:jobId AS text),
            'job:'||CAST(:jobId AS text)||':review:'||CAST(:commandId AS text)||':'||CAST(u.id AS text),
            jsonb_build_object('jobId',CAST(:jobId AS text),'commandId',CAST(:commandId AS text),'decision',:decision)
          FROM company_users cu JOIN users u ON u.id=cu.user_id WHERE cu.company_id=:companyId AND u.status='ACTIVE'
          ON CONFLICT(dedupe_key) DO NOTHING
          """).param("type",type).param("title",title).param("body",body).param("jobId",jobId).param("commandId",commandId)
                .param("decision",decision).param("companyId",companyId).update();
    }
}
