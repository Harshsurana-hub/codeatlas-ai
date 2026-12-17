-- Run this in your Supabase SQL Editor to enable persistent repository graphs & AI analysis history.

create extension if not exists "pgcrypto";

create table if not exists public.repos (
  id uuid primary key default gen_random_uuid(),
  repo_url text not null,
  owner text not null,
  repo_name text not null,
  node_count integer not null default 0,
  edge_count integer not null default 0,
  graph_json jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists repos_created_at_idx on public.repos (created_at desc);

create table if not exists public.analyses (
  id uuid primary key default gen_random_uuid(),
  repo_id uuid references public.repos(id) on delete cascade,
  kind text not null check (kind in ('query', 'impact')),
  prompt text not null,
  result_json jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists analyses_repo_id_idx on public.analyses (repo_id);

alter table public.repos enable row level security;
alter table public.analyses enable row level security;

create policy "Allow public read repos"
  on public.repos for select
  to anon, authenticated
  using (true);

create policy "Allow public insert repos"
  on public.repos for insert
  to anon, authenticated
  with check (true);

create policy "Allow public read analyses"
  on public.analyses for select
  to anon, authenticated
  using (true);

create policy "Allow public insert analyses"
  on public.analyses for insert
  to anon, authenticated
  with check (true);
