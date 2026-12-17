-- Discipline folders group disciplines without copying their logs or targets.
-- Each row belongs to one account, like every other synced table.

create table if not exists public.discipline_folders (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.discipline_folders enable row level security;

drop policy if exists "Users manage their discipline folders" on public.discipline_folders;
create policy "Users manage their discipline folders"
  on public.discipline_folders
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter table public.disciplines
  add column if not exists folder_id text;

create index if not exists disciplines_folder_idx
  on public.disciplines (user_id, folder_id);
