-- 付き合いはじめた日は、空のまま作って、あとから入れてもよい（2026-12-06 に決めた）。
-- 相手への知らせの文を分けるために、最後の変更が「入れた（空から）」「なおした」「戻した」のどれかを覚える。
-- （どちらも start_date_prev が空になるので、それだけでは「空から入れた」と「前の日付に戻した」を見分けられない）
alter table public.couples add column start_date_change text check (start_date_change in ('set', 'change', 'revert'));

-- 中身は 20261205140000_pairing.sql と同じ。start_date_change を書くところだけ足した（create or replace なので、権限はそのまま）
create or replace function public.set_start_date(new_date date) returns public.couples
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := public.me();
  c uuid := public.my_couple();
  result public.couples;
begin
  if c is null then
    raise exception 'not_in_couple';
  end if;
  -- 右側の start_date は、なおす前の値
  update public.couples
  set start_date_prev = start_date, start_date = new_date, start_date_changed_at = now(), start_date_changed_by = who,
      start_date_change = case when start_date is null then 'set' else 'change' end
  where id = c and start_date is distinct from new_date;
  select * into result from public.couples where id = c;
  return result;
end $$;

create or replace function public.revert_start_date() returns public.couples
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := public.me();
  c uuid := public.my_couple();
  result public.couples;
begin
  if c is null then
    raise exception 'not_in_couple';
  end if;
  update public.couples
  set start_date = start_date_prev, start_date_prev = null, start_date_changed_at = now(), start_date_changed_by = who,
      start_date_change = 'revert'
  where id = c and start_date_prev is not null and start_date_changed_at > now() - interval '30 days'
  returning * into result;
  if result.id is null then
    raise exception 'revert_unavailable';
  end if;
  return result;
end $$;
