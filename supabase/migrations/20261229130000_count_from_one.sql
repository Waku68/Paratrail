-- 日数の数え方（ふたり共通。設計書 D9）：付き合いはじめた日を 1 日めと数えるか（韓国のふつうの数え方）。
-- はじめは false（次の日が 1 日め）。変わるのは、付き合いはじめた日からの日数と 100日ごとだけ。月ごと・年ごとの記念日は変わらない
alter table public.couples add column count_from_one boolean not null default false;

-- 数え方をえらぶ（ふたりとも）。同じなら何も書かない（相手に知らせも送らない）
create function public.set_count_from_one(from_one boolean) returns public.couples
language plpgsql security definer set search_path = '' as $$
declare
  c uuid;
  result public.couples;
begin
  perform public.me();   -- サインインしていなければ止める
  c := public.my_couple();
  if c is null then
    raise exception 'not_in_couple';
  end if;
  update public.couples set count_from_one = from_one where id = c and count_from_one <> from_one;
  select * into result from public.couples where id = c;
  return result;
end $$;
revoke execute on function public.set_count_from_one(boolean) from public, anon, authenticated;
grant execute on function public.set_count_from_one(boolean) to authenticated;

-- 朝の通知：中身は 20261226120000_notify.sql と同じ。from_one を足した（create or replace なので、権限はそのまま）
create or replace function public.notify_due(after_token text, most integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  with due as (
    select d.token, d.platform, d.lang, public.local_now(d.tz)::date as today, c.id as couple_id, c.start_date, c.count_from_one
    from public.device_tokens d
      join public.couple_members m on m.user_id = d.user_id and m.left_at is null
      join public.couples c on c.id = m.couple_id and c.closing_at is null
    where d.token > after_token
      and extract(hour from public.local_now(d.tz)) between 8 and 10
      and d.sent_on is distinct from public.local_now(d.tz)::date
    order by d.token
    limit most
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'token', due.token, 'platform', due.platform, 'lang', due.lang, 'today', due.today, 'start', due.start_date, 'from_one', due.count_from_one,
    'days', (select coalesce(jsonb_agg(jsonb_build_object('title', e.title, 'date', e.date) order by e.date, e.created_at), '[]'::jsonb)
             from public.entries e
             where e.couple_id = due.couple_id and e.section = 'anniversary' and e.date <= due.today)
  ) order by due.token), '[]'::jsonb)
  from due;
$$;
