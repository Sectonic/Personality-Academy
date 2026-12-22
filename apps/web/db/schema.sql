create extension if not exists unaccent;
create table if not exists ops_type (
  code text primary key,
  modality text not null check (modality in ('FF','FM','MF','MM')),
  lead text not null,
  support text not null,
  animals text not null,
  unique (modality,lead,support,animals)
);
create table if not exists person (
  id integer generated always as identity primary key,
  archive_id uuid unique not null,
  name text not null,
  type_code text not null references ops_type(code),
  social smallint check (social between 1 and 4),
  image text,
  links jsonb not null default '[]',
  archive_page int not null,
  listed boolean not null default true
);
create index if not exists person_type on person(type_code);
create table if not exists daily_usage (
  visitor uuid primary key,
  day date not null,
  used smallint not null constraint daily_usage_200_check check (used between 1 and 200)
);
create index if not exists usage_day on daily_usage(day);

create table if not exists network_usage (
  fingerprint text primary key,
  day date not null,
  used smallint not null constraint network_usage_500_check check (used between 1 and 500)
);
-- Widen existing counters without resetting today’s usage. The application enforces each tier.
alter table daily_usage drop constraint if exists daily_usage_used_check, drop constraint if exists daily_usage_50_check;
alter table network_usage drop constraint if exists network_usage_used_check, drop constraint if exists network_usage_125_check;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'daily_usage'::regclass and conname = 'daily_usage_200_check') then
    alter table daily_usage add constraint daily_usage_200_check check (used between 1 and 200);
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'network_usage'::regclass and conname = 'network_usage_500_check') then
    alter table network_usage add constraint network_usage_500_check check (used between 1 and 500);
  end if;
end $$;
create table if not exists chat_thread (
  visitor uuid not null,
  id uuid not null,
  created_at timestamptz not null default now(),
  title text not null,
  pinned boolean not null default false,
  renamed boolean not null default false,
  primary key(visitor,id)
);
create table if not exists chat_turn (
  id bigint generated always as identity primary key,
  visitor uuid not null,
  thread uuid not null,
  question text not null,
  answer text not null default '',
  visual jsonb,
  status text not null default 'stopped' check (status in ('stopped','done','error')),
  foreign key (visitor,thread) references chat_thread(visitor,id) on delete cascade
);
create index if not exists chat_turn_by_thread on chat_turn(visitor,thread,id);

-- A unique monotonic turn id is also a stable cursor for recent activity.
alter table chat_thread add column if not exists last_turn bigint;
alter table chat_thread add column if not exists entry_context jsonb;
update chat_thread t set last_turn=(
  select max(m.id) from chat_turn m where m.visitor=t.visitor and m.thread=t.id
) where last_turn is null;
create index if not exists chat_thread_recent on chat_thread(visitor,pinned,last_turn desc);

-- Keep retrieval IDs and text hashes out of messages and shared snapshots.
alter table chat_turn add column if not exists recall_keys text[] not null default '{}';

-- A running turn keeps a bounded lease. If its worker disappears, it reverts to stopped.
alter table chat_turn add column if not exists run_id uuid;
alter table chat_turn add column if not exists running_until timestamptz;
create unique index if not exists chat_run on chat_turn(visitor, run_id) where run_id is not null;

-- When a turn was asked. Turns from before this column carry the time it was added, not their own.
alter table chat_turn add column if not exists created_at timestamptz not null default now();
-- run_id is also the key of the turn's row in ai_spend (join ai_spend s on s.run = chat_turn.run_id).

-- An unlisted link owns a frozen copy. Deleting its source revokes every link.
create table if not exists chat_share (
  id uuid primary key default gen_random_uuid(),
  visitor uuid not null,
  thread uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  title text not null,
  turns jsonb not null,
  foreign key (visitor,thread) references chat_thread(visitor,id) on delete cascade
);
create index if not exists chat_share_owner on chat_share(visitor,thread,created_at desc);

-- Ephemeral safeguards, deliberately independent of the user's chat history.
create table if not exists request_rate (
  scope text not null,
  fingerprint text not null,
  minute timestamptz not null,
  hits integer not null,
  primary key (scope, fingerprint)
);
create index if not exists request_rate_expiry on request_rate(minute);

create table if not exists ai_spend (
  run uuid primary key,
  day date not null,
  visitor uuid not null,
  fingerprint text not null,
  active_until timestamptz,
  micro_usd bigint not null check (micro_usd >= 0)
);
create index if not exists ai_spend_day on ai_spend(day);
create index if not exists ai_spend_active on ai_spend(active_until) where active_until is not null;

-- Server-only training-scope primary sources. No public route serves raw passages.
create table if not exists ops_source (
  id text primary key, kind text not null check (kind in ('ebook','glossary','library')),
  title text not null, body text[] not null
);
create table if not exists ops_chunk (
  source_id text references ops_source on delete cascade,
  first_line integer not null, terms tsvector not null,
  primary key (source_id,first_line)
);
create index if not exists ops_chunk_terms on ops_chunk using gin (terms);

-- Keep the archive filename as a fallback. A changed source invalidates its previous upload.
alter table person add column if not exists portrait_key text;
alter table person add column if not exists portrait_source text;

-- Public-facing action labels and lesson checkpoints only. No model reasoning or raw tool inputs.
alter table chat_turn add column if not exists details jsonb;
alter table chat_share add column if not exists entry_context jsonb;

create extension if not exists vector;
create table if not exists kb_sources (
  id text primary key, kind text not null, title text not null, body text not null,
  body_tsv tsvector generated always as (to_tsvector('english', title || ' ' || body)) stored
);
create index if not exists kb_sources_body on kb_sources using gin(body_tsv);
create index if not exists kb_sources_kind on kb_sources(kind);
create table if not exists kb_chunks (
  id integer primary key, source_id text not null references kb_sources(id) on delete cascade,
  first_pos integer not null, last_pos integer not null, content text not null,
  content_tsv tsvector generated always as (to_tsvector('english', content)) stored,
  embedding halfvec(1024)
);
create index if not exists kb_chunks_content on kb_chunks using gin(content_tsv);
create index if not exists kb_chunks_source on kb_chunks(source_id);
create index if not exists kb_chunks_embedding on kb_chunks using hnsw(embedding halfvec_cosine_ops);
create table if not exists typing_sessions (
  id uuid primary key default gen_random_uuid(), token_hash text unique not null,
  person_id integer references person(id) on delete set null,
  subject_name text, eval_run_id text, label text,
  exclude_terms text[] not null default '{}', exclude_source_ids text[] not null default '{}',
  exclude_kinds text[] not null default '{}', created_at timestamptz not null default now()
);
create table if not exists typing_query_logs (
  id bigint generated always as identity primary key,
  session_id uuid not null references typing_sessions(id) on delete cascade,
  endpoint text not null, args jsonb not null, mode text, hits integer not null default 0,
  filtered integer not null default 0, blocked boolean not null default false,
  status integer not null, latency_ms integer not null, created_at timestamptz not null default now()
);
alter table typing_query_logs add column if not exists backend text not null default 'postgres';
create index if not exists typing_logs_session on typing_query_logs(session_id, created_at);

-- Deny access through public Data API roles. The server connects as table owner.
alter table kb_sources enable row level security;
alter table kb_chunks enable row level security;
alter table typing_sessions enable row level security;
alter table typing_query_logs enable row level security;

-- The type a signed-in user saved as their own. No row means nothing is saved. visitor is
-- pa_owner.owner, whose table only exists where accounts do, so account deletion clears it.
create table if not exists user_type (
  visitor uuid primary key,
  saved_type text not null references ops_type(code),
  social smallint check (social between 1 and 4),
  use_saved_type boolean not null default true
);
alter table user_type enable row level security;

-- The saved type a chat started with: {code, social, use}. It is set once, so changing or removing the
-- saved type starts with the next chat. `use` is the “My type” choice, and counts only once the
-- account has no saved type to hold it.
alter table chat_thread add column if not exists type_context jsonb;
