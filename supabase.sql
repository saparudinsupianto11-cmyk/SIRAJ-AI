-- Jalankan di Supabase Dashboard > SQL Editor.
-- Aktifkan Email provider pada Authentication > Providers.
create extension if not exists pgcrypto;

create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Percakapan baru',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists chats_user_updated_idx on public.chats(user_id, updated_at desc);
create index if not exists messages_chat_created_idx on public.messages(chat_id, created_at);

alter table public.chats enable row level security;
alter table public.messages enable row level security;

drop policy if exists "Users manage own chats" on public.chats;
create policy "Users manage own chats" on public.chats
for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users read own messages" on public.messages;
create policy "Users read own messages" on public.messages
for select to authenticated using (auth.uid() = user_id);

drop policy if exists "Users insert own messages" on public.messages;
create policy "Users insert own messages" on public.messages
for insert to authenticated with check (
  auth.uid() = user_id and exists (
    select 1 from public.chats c where c.id = chat_id and c.user_id = auth.uid()
  )
);

-- Batasi update pesan dari browser; aplikasi hanya perlu update updated_at pada tabel chats.
drop policy if exists "Users update own chats" on public.chats;
create policy "Users update own chats" on public.chats
for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
