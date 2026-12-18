-- Validation signals from recruiters on recommended roles.
-- Append-only: rows are never updated or deleted by the app; an undo is a new row pointing at the one it reverses.
-- Only the demo's /api/rank (feedback=1) reads good_match rows and passes them to the hybrid ranker as an explicit input.
-- The eval, training and the other rankers never read this table. Other kinds are stored and not used yet.
-- alert_level: the recruiter's chosen alert line (`level`, a score; null = back to the suggested level). No role. Latest row wins.
create schema if not exists matching;
create table if not exists matching.recommendation_event (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  list_id uuid not null,            -- one per list offered; a role gets a 'shown' row when its card comes into view
  recruiter_id text not null,
  role_id text,                     -- null for an undo
  kind text not null check (kind in ('shown', 'save', 'pass', 'fact', 'undo', 'good_match', 'alert_level')),
  position int,                     -- 1-based rank in the list shown
  ranker text,
  as_of date,
  reason text check (reason in ('wrong_kind', 'pay', 'client', 'crowded', 'no_candidates')),  -- pass reason
  fact_group text check (fact_group in ('semantic', 'skills', 'company', 'track_record', 'preferences', 'popularity', 'comp', 'saved')),
  verdict text check (verdict in ('right', 'not_right')),
  undoes bigint references matching.recommendation_event (id),
  level double precision,           -- alert_level only: score the alert line sits at
  check (role_id is not null or kind in ('undo', 'alert_level')),
  check (kind <> 'undo' or undoes is not null)
);
create index if not exists recommendation_event_recruiter_idx on matching.recommendation_event (recruiter_id, at);

-- A database that already has the table. Keeps every row and every kind the checks already allow:
-- `not valid` applies a check to new rows only, so rows of a kind since removed do not stop setup.
alter table matching.recommendation_event add column if not exists level double precision;
do $$
declare c record; d text;
begin
  -- Add alert_level to the kind list, whatever other kinds the check already holds.
  select pg_get_constraintdef(oid) into d from pg_constraint
    where conrelid = 'matching.recommendation_event'::regclass and conname = 'recommendation_event_kind_check';
  if d is null or d not like '%alert_level%' then
    alter table matching.recommendation_event drop constraint if exists recommendation_event_kind_check;
    execute 'alter table matching.recommendation_event add constraint recommendation_event_kind_check '
      || coalesce(replace(d, '''good_match''::text', '''good_match''::text, ''alert_level''::text'),
                  'check (kind in (''shown'', ''save'', ''pass'', ''fact'', ''undo'', ''good_match'', ''alert_level'')) not valid');
  end if;
  -- The role check, found by definition (it may be unnamed): a role is required except for the kinds listed.
  for c in select conname, pg_get_constraintdef(oid) as def from pg_constraint
    where conrelid = 'matching.recommendation_event'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%role_id IS NOT NULL%' and pg_get_constraintdef(oid) not like '%alert_level%'
  loop
    execute format('alter table matching.recommendation_event drop constraint %I', c.conname);
    execute 'alter table matching.recommendation_event add constraint recommendation_event_role_ck '
      || case when c.def like '%ARRAY[%' then replace(c.def, '''undo''::text', '''undo''::text, ''alert_level''::text')
              else 'check (role_id is not null or kind in (''undo'', ''alert_level'')) not valid' end;
  end loop;
end $$;
