-- 曲を Apple Music に（設計書 §8.4、docs/phase3.md の 9）。
-- 1人が1日に Apple Music の API（Edge Function の music）を呼べる回数の上限。地図と同じ表・同じ関数（maps_usage・use_maps）で数える。
--  ・song_search：曲をさがす　・songs：保存した曲を ID から引く
-- 何をさがしたかは残さない（種類と回数だけ）。use_maps で変えたのは most の行だけ
alter table public.maps_usage drop constraint maps_usage_kind_check;
alter table public.maps_usage add constraint maps_usage_kind_check check (kind in ('token', 'search', 'places', 'song_search', 'songs'));

create or replace function public.use_maps(who uuid, what text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'utc')::date;
  most integer := case what when 'search' then 200 when 'places' then 200 when 'token' then 100 when 'song_search' then 300 when 'songs' then 300 end;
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
