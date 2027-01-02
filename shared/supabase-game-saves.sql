-- 공통 게임 클라우드 저장 테이블 (솔로몬 메이커, 노아의 방주 및 향후 추가 게임 공용)
-- Supabase Dashboard > SQL Editor 에서 실행하세요.
-- 기존 david 게임의 public.saves 테이블과 delete_account() RPC는 그대로 유지됩니다.

create table if not exists public.game_saves (
  user_id uuid not null references auth.users(id) on delete cascade,
  game_id text not null check (game_id in ('solomon', 'noah')),
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 131072),
  updated_at timestamptz not null default now(),
  primary key (user_id, game_id)
);

-- updated_at 자동 갱신
create or replace function public.touch_game_saves_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_game_saves_updated_at on public.game_saves;
create trigger trg_game_saves_updated_at
  before update on public.game_saves
  for each row
  execute function public.touch_game_saves_updated_at();

-- RLS (Row Level Security): 로그인한 본인 기록만 읽기/쓰기/삭제 허용
alter table public.game_saves enable row level security;

drop policy if exists "game_saves_select_own" on public.game_saves;
create policy "game_saves_select_own"
  on public.game_saves for select
  using (auth.uid() = user_id);

drop policy if exists "game_saves_insert_own" on public.game_saves;
create policy "game_saves_insert_own"
  on public.game_saves for insert
  with check (auth.uid() = user_id);

drop policy if exists "game_saves_update_own" on public.game_saves;
create policy "game_saves_update_own"
  on public.game_saves for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "game_saves_delete_own" on public.game_saves;
create policy "game_saves_delete_own"
  on public.game_saves for delete
  using (auth.uid() = user_id);
