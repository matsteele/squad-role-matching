-- Validation signals from recruiters on recommended roles.
-- Append-only: rows are never updated or deleted by the app; an undo is a new row pointing at the one it reverses.
-- Only the demo's /api/rank (feedback=1) reads good_match, pin and weights rows and passes them to the hybrid ranker as an explicit input.
-- The eval, training and the other rankers never read this table. Other kinds are stored and not used yet.
-- cart: a role the recruiter chose to work on now (role_id; undo = remove). cart_order: the full order of the cart (role_ids, no role; latest wins). Stored, never read by the ranker.
-- alert: one alert the recruiter set (`level`, a score; `choices` jsonb (what the recruiter asked for, null = nothing; pins are read as Prefer while pins are live); `weights` as below; `alert_no` given by the server, kept by an edit). No role.
--   An edit is a new alert row plus an undo row for the old one, written together. Remove = undo. Nothing is sent: the page replays which roles would have raised it.
-- alert_level: older rows, no longer written. The latest one that is not undone and has a level counts as alert 1, with the pins (as choices) and weights that were live when it was stored.
-- weights: the recruiter's own multipliers per signal group (`weights`, jsonb like {"skills":"more"}; null = the model's own weights). No role. Latest row wins.
-- sort: shown rows only, the order the list was in; `position` is then the place in that order; null = a row from before sorting existed, always the recommended order.
-- On every other kind `position` is the place in the recommendations.
create schema if not exists matching;
create table if not exists matching.recommendation_event (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  list_id uuid not null,            -- one per list offered; a role gets a 'shown' row when its card comes into view
  recruiter_id text not null,
  role_id text,                     -- null for an undo
  kind text not null check (kind in ('shown', 'save', 'pass', 'fact', 'undo', 'good_match', 'pin', 'alert_level', 'alert',
    'weights', 'cart', 'cart_order')),
  position int,                     -- 1-based rank in the list shown
  ranker text,
  as_of date,
  reason text check (reason in ('wrong_kind', 'pay', 'client', 'crowded', 'no_candidates')),  -- pass reason
  fact_group text check (fact_group in ('semantic', 'skills', 'company', 'track_record', 'preferences', 'popularity', 'comp', 'saved')),
  verdict text check (verdict in ('right', 'not_right')),
  undoes bigint references matching.recommendation_event (id),
  level double precision,           -- alert_level only: score the alert line sits at
  pin_group text check (pin_group in ('location', 'setup', 'function')),  -- pin rows only: a value pinned for one request
  pin_value text,
  role_ids text[],                  -- cart_order only: the cart's roles in the recruiter's order
  weights jsonb,                    -- weights and alert rows: step per signal group; null = the model's own weights
  choices jsonb,                    -- alert rows (and choices rows): what the recruiter asked for; null = nothing
  alert_no int,                     -- alert rows only: the number the recruiter sees ("Alert 2")
  sort text check (sort in ('recommended', 'newest', 'pay', 'recruiters', 'company')),  -- shown rows only: the order the list was in
  constraint recommendation_event_role_ck check (role_id is not null or kind in ('undo', 'pin', 'preferences', 'alert_level', 'alert',
    'weights', 'cart_order')),
  constraint recommendation_event_pin_ck check (kind <> 'pin' or (pin_group is not null and pin_value is not null)),
  constraint recommendation_event_alert_ck check (kind <> 'alert' or (level is not null and alert_no is not null and alert_no >= 1
    and (choices is null or jsonb_typeof(choices) = 'object'))),
  check (kind <> 'undo' or undoes is not null)
);
create index if not exists recommendation_event_recruiter_idx on matching.recommendation_event (recruiter_id, at);

-- A database that already has the table: add the columns and bring the checks up to date. Keeps every row:
-- `not valid` applies a check to new rows only, so rows of a kind since removed do not stop setup.
alter table matching.recommendation_event add column if not exists level double precision;
alter table matching.recommendation_event add column if not exists pin_group text;
alter table matching.recommendation_event add column if not exists pin_value text;
alter table matching.recommendation_event add column if not exists role_ids text[];
alter table matching.recommendation_event add column if not exists weights jsonb;
alter table matching.recommendation_event add column if not exists choices jsonb;
alter table matching.recommendation_event add column if not exists alert_no int;
alter table matching.recommendation_event add column if not exists sort text;
-- An unreleased draft of this file added `pins` to the table; the alerts use `choices`.
alter table matching.recommendation_event drop column if exists pins;
alter table matching.recommendation_event drop constraint if exists recommendation_event_kind_check;
alter table matching.recommendation_event add constraint recommendation_event_kind_check
  check (kind in ('shown', 'save', 'pass', 'fact', 'undo', 'good_match', 'pin', 'alert_level', 'alert',
    'weights', 'cart', 'cart_order')) not valid;

-- The role check may sit under a generated name on older databases, so drop it by what it says and add it back.
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'matching.recommendation_event'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) ilike '%role_id is not null%' loop
    execute format('alter table matching.recommendation_event drop constraint %I', c.conname);
  end loop;
end $$;
alter table matching.recommendation_event add constraint recommendation_event_role_ck
  check (role_id is not null or kind in ('undo', 'pin', 'preferences', 'alert_level', 'alert',
    'weights', 'cart_order')) not valid;
alter table matching.recommendation_event drop constraint if exists recommendation_event_pin_group_check;
alter table matching.recommendation_event add constraint recommendation_event_pin_group_check
  check (pin_group in ('location', 'setup', 'function')) not valid;
alter table matching.recommendation_event drop constraint if exists recommendation_event_pin_ck;
alter table matching.recommendation_event add constraint recommendation_event_pin_ck
  check (kind <> 'pin' or (pin_group is not null and pin_value is not null)) not valid;
alter table matching.recommendation_event drop constraint if exists recommendation_event_alert_ck;
alter table matching.recommendation_event add constraint recommendation_event_alert_ck
  check (kind <> 'alert' or (level is not null and alert_no is not null and alert_no >= 1 and (choices is null or jsonb_typeof(choices) = 'object'))) not valid;
alter table matching.recommendation_event drop constraint if exists recommendation_event_sort_check;
alter table matching.recommendation_event add constraint recommendation_event_sort_check
  check (sort in ('recommended', 'newest', 'pay', 'recruiters', 'company')) not valid;
