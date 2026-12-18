-- Validation signals from recruiters on recommended roles.
-- Append-only: rows are never updated or deleted by the app; an undo is a new row pointing at the one it reverses.
-- Only the demo's /api/rank (feedback=1) reads good_match rows and passes them to the hybrid ranker as an explicit input.
-- The eval, training and the other rankers never read this table. Other kinds are stored and not used yet.
create schema if not exists matching;
create table if not exists matching.recommendation_event (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  list_id uuid not null,            -- one per list offered; a role gets a 'shown' row when its card comes into view
  recruiter_id text not null,
  role_id text,                     -- null for a preferences signal
  kind text not null check (kind in ('shown', 'save', 'pass', 'fact', 'preferences', 'undo', 'good_match')),
  position int,                     -- 1-based rank in the list shown
  ranker text,
  as_of date,
  reason text check (reason in ('wrong_kind', 'pay', 'client', 'crowded', 'no_candidates')),  -- pass reason
  fact_group text check (fact_group in ('semantic', 'skills', 'company', 'track_record', 'preferences', 'popularity', 'comp', 'saved')),
  verdict text check (verdict in ('right', 'not_right')),
  undoes bigint references matching.recommendation_event (id),
  check (role_id is not null or kind in ('preferences', 'undo')),
  check (kind <> 'undo' or undoes is not null)
);
create index if not exists recommendation_event_recruiter_idx on matching.recommendation_event (recruiter_id, at);

-- A database that already has the table: widen the kind check to include good_match. Keeps every row.
alter table matching.recommendation_event drop constraint if exists recommendation_event_kind_check;
alter table matching.recommendation_event add constraint recommendation_event_kind_check
  check (kind in ('shown', 'save', 'pass', 'fact', 'preferences', 'undo', 'good_match'));
