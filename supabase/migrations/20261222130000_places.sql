-- 場所さがしを Apple に（設計書 §8.3、docs/phase3.md の 5）。
--  ・entries.place_id：さがして選んだ場所は、座標（lat・lng）のかわりに Apple の Place ID を保存する
--    （Apple の規約で、さがした場所の座標は保存できない。Place ID は保存してよい）。地図をタップして置いたピンは、今までどおり lat・lng
--  ・maps_usage：1人が1日に Apple の地図の API を呼べる回数の上限（無料の回数は、開発者のアカウント全体で数えるため）。
--    数えるのは Edge Functions（maps・maps-token）だけ。何をさがしたかは残さない（種類と回数だけ）

alter table public.entries add column place_id text
  constraint entries_place_id check (place_id ~ '^[A-Za-z0-9_-]{1,128}$');

create table public.maps_usage (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  kind text not null check (kind in ('token', 'search', 'places')),
  n integer not null default 0,
  primary key (user_id, day, kind)
);
alter table public.maps_usage enable row level security;
revoke all on public.maps_usage from public, anon, authenticated;
grant select, insert, update, delete on public.maps_usage to service_role;

-- 1回使う。上限をこえていたら false（こえた分は数えない）。前の日の数は、そのとき消す。日の区切りは UTC
create function public.use_maps(who uuid, what text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'utc')::date;
  most integer := case what when 'search' then 200 when 'places' then 200 when 'token' then 100 end;
  used integer;
begin
  if most is null then
    raise exception 'unknown_kind';
  end if;
  delete from public.maps_usage where user_id = who and day < today;
  insert into public.maps_usage as u (user_id, day, kind, n) values (who, today, what, 1)
    on conflict (user_id, day, kind) do update set n = u.n + 1 where u.n < most
    returning n into used;
  return used is not null;   -- 上限に届いていると、なおす行がないので null
end $$;
revoke execute on function public.use_maps(uuid, text) from public, anon, authenticated;
grant execute on function public.use_maps(uuid, text) to service_role;
