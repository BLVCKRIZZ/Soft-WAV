alter table public.playlists
  add column if not exists recipe jsonb not null default '{}'::jsonb,
  add column if not exists versions jsonb not null default '[]'::jsonb;
