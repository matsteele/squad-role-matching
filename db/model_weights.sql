create schema if not exists matching;
create table if not exists matching.model_weights (
  id serial primary key,
  name text not null,
  train_cutoff timestamptz not null,
  features text[] not null,
  model jsonb not null,
  metrics jsonb,
  created_at timestamptz default now()
);
