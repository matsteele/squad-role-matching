-- Owned by the embeddings thread. Idempotent.
create extension if not exists vector;
create schema if not exists matching;

create table if not exists matching.role_embedding (
  role_id text not null,
  model text not null,
  text_hash text not null,
  embedding vector(1536) not null,
  embedded_at timestamptz not null default now(),
  primary key (role_id, model)
);
