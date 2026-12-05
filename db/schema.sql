-- Esquema do painel. Pode rodar mais de uma vez sem problema.

create table if not exists profiles (
  id          serial primary key,
  name        text not null,
  created_at  timestamptz not null default now()
);

create table if not exists accounts (
  id               serial primary key,
  profile_id       int not null references profiles(id) on delete cascade,
  platform         text not null,            -- youtube | instagram | tiktok
  external_id      text not null,            -- id do canal/conta na plataforma
  title            text not null,
  handle           text,
  thumbnail        text,
  access_token     text,                     -- cifrado (AES-256-GCM)
  refresh_token    text,                     -- cifrado (AES-256-GCM)
  token_expires_at timestamptz,
  followers        bigint,
  total_views      bigint,
  post_count       bigint,
  status           text not null default 'ok', -- ok | erro | reconectar
  last_error       text,
  last_synced_at   timestamptz,
  created_at       timestamptz not null default now(),
  unique (platform, external_id)
);

create table if not exists account_snapshots (
  account_id  int not null references accounts(id) on delete cascade,
  day         date not null,
  followers   bigint,
  total_views bigint,
  post_count  bigint,
  primary key (account_id, day)
);

create table if not exists posts (
  id               serial primary key,
  account_id       int not null references accounts(id) on delete cascade,
  external_id      text not null,
  title            text not null default '',
  url              text not null,
  thumbnail        text,
  published_at     timestamptz not null,
  duration_seconds int,
  views            bigint,
  likes            bigint,
  comments         bigint,
  shares           bigint,
  updated_at       timestamptz not null default now(),
  unique (account_id, external_id)
);

create index if not exists posts_account_published on posts (account_id, published_at desc);

create table if not exists post_snapshots (
  post_id  int not null references posts(id) on delete cascade,
  day      date not null,
  views    bigint,
  likes    bigint,
  comments bigint,
  shares   bigint,
  primary key (post_id, day)
);

-- Bloqueia acesso pela API pública do Supabase (chave anon). O app conecta
-- direto como dono das tabelas, que não é afetado por RLS.
alter table profiles          enable row level security;
alter table accounts          enable row level security;
alter table account_snapshots enable row level security;
alter table posts             enable row level security;
alter table post_snapshots    enable row level security;
