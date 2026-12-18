-- db/interaction.sql: who worked or saved which role, and when. Safe to re-run.
begin;
create schema if not exists matching;
drop table if exists matching.interaction;
drop table if exists matching.interaction_event;
drop table if exists matching.excluded_role;

-- Roles no ranker may learn from or be scored on (contract). Squad's own roles: Squad hiring
-- through its own network drew 40 to 74 recruiters each in Jan 2026, which is not role fit.
create table matching.excluded_role as
select r.id as role_id, 'squad_own_role'::text as reason
from "Role" r join "Company" co on co.id = r."companyId"
where co.name ilike 'squad%';
alter table matching.excluded_role add primary key (role_id);

-- One row per recruiter event; rankers aggregate this as of asOf (leakage L1).
create table matching.interaction_event as
select c."userId"                                  as recruiter_id,
       a."roleId"                                  as role_id,
       a."createdAt"                               as at,
       'submit'::text                              as kind,
       case when a."applicationOrigin" = 'DASHBOARD' then 'strong' else 'weak' end as grade,
       (a."createdAt"::date = date '2025-09-22')   as imported,
       ( coalesce(a."stageWithClient",'') not in ('', '🟦 Application Received', 'Application Received')
         or a."internalStatus" in ('Shared with client','In process with client','Rejected by client',
                                   'Accepted by client','Placed') )                as reached_client,
       ( coalesce(a."stageWithClient",'') ~* '(stage|final call|negotiation|placed|reference check|technical interview|missed 1st call|rescheduling)'
         or a."internalStatus" in ('Placed','Accepted by client') )                as interviewed,
       a.id                                        as source_id
from "CandidateApplication" a
join "Candidate" c on c.id = a."candidateId"
join "User" u      on u.id = c."userId" and u."userType" = 'RECRUITER'
where a."roleId" is not null
  and (    a."applicationOrigin" = 'DASHBOARD'
       or (a."applicationOrigin" is null and a."createdAt" < timestamp '2026-01-27'))
  and a."roleId" not in (select role_id from matching.excluded_role)
union all
select s."userId", s."roleId", s."savedAt", 'save', 'strong', false, false, false, null
from "SavedRole" s
join "User" u on u.id = s."userId" and u."userType" = 'RECRUITER'
where s."roleId" not in (select role_id from matching.excluded_role);

create index on matching.interaction_event (at);
create index on matching.interaction_event (recruiter_id, role_id);

create table matching.interaction as
select recruiter_id, role_id,
       min(at)                                                             as first_at,
       bool_or(kind = 'save')                                              as saved,
       (count(*) filter (where kind = 'submit'))::int                      as submitted,
       (count(*) filter (where kind = 'submit' and reached_client))::int   as reached_client,
       (count(*) filter (where kind = 'submit' and interviewed))::int      as interviewed,
       (count(*) filter (where kind = 'submit' and grade = 'strong'))::int as submitted_dashboard,
       (count(*) filter (where kind = 'submit' and grade = 'weak'))::int   as submitted_untagged,
       case when bool_or(grade = 'strong') then 'strong' else 'weak' end   as grade,
       (min(at)::date = date '2025-09-22')                                 as imported
from matching.interaction_event
group by recruiter_id, role_id;

alter table matching.interaction add primary key (recruiter_id, role_id);
create index on matching.interaction (first_at);
commit;
