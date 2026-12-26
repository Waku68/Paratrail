-- 記念日の朝の通知（Phase 4。設計書 §6.1、docs/phase4.md）。
-- 端末ごとの通知の宛先（APNs のトークン）を覚え、データベースの時計が 1時間ごとに Edge Function の notify を呼ぶ。
-- 行があること＝通知がオン（オフにした・サインアウトした・退会した端末は、行を消す）。
create table public.device_tokens (
  token text primary key check (token ~ '^[0-9a-f]{64,200}$'),   -- 端末の宛先。1台に1行（人が変わったら、新しい人のものになる）
  user_id uuid not null references auth.users on delete cascade,
  platform text not null default 'ios' check (platform in ('ios', 'android')),   -- あとで Android 版を作るため（設計書 §5.5）
  lang text not null check (lang ~ '^[a-z]{2,3}$'),              -- 送る文の言語（アプリで今えらんでいるもの）
  tz text not null,                                              -- 時間帯（Asia/Tokyo など）。この時間帯の朝に送る
  sent_on date,                                                  -- さいごに送った日（その端末の日付）。同じ日に2回送らない
  updated_at timestamptz not null default now()
);
create index device_tokens_user on public.device_tokens (user_id, updated_at desc);
alter table public.device_tokens enable row level security;
-- アプリは表にさわれない（下の2つの関数だけ）
revoke all on public.device_tokens from public, anon, authenticated;
grant select, insert, update, delete on public.device_tokens to service_role;

-- その時間帯の今の日時。知らない時間帯なら null（1台のおかしな値で、全員の分が止まらないように）
create function public.local_now(zone text) returns timestamp
language plpgsql stable set search_path = '' as $$
begin
  return now() at time zone zone;
exception when others then
  return null;
end $$;

-- 通知をオンにする・言語や時間帯を新しくする（アプリを開くたびに呼ぶ）。
-- 同じ端末で別の人がサインインしたら、宛先はその人のものになる（前の人の記念日は、もう届かない）
create function public.save_device(device text, platform text, lang text, tz text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := auth.uid();
begin
  if who is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  if public.local_now(save_device.tz) is null or length(save_device.tz) > 64 then
    raise exception 'bad_timezone';
  end if;
  insert into public.device_tokens as d (token, user_id, platform, lang, tz)
    values (lower(device), who, save_device.platform, save_device.lang, save_device.tz)
    on conflict (token) do update set
      user_id = excluded.user_id, platform = excluded.platform, lang = excluded.lang, tz = excluded.tz, updated_at = now(),
      sent_on = case when d.user_id = excluded.user_id then d.sent_on end;
  -- 1人 10 台まで（古いものから消す）
  delete from public.device_tokens where token in (
    select t.token from public.device_tokens t where t.user_id = who order by t.updated_at desc, t.token offset 10);
end $$;

-- 通知をオフにする・サインアウトする：この端末の宛先を消す（自分のものだけ）
create function public.drop_device(device text) returns void
language sql security definer set search_path = '' as $$
  delete from public.device_tokens where token = lower(device) and user_id = auth.uid();
$$;

-- 今、朝の通知を送る端末（notify が呼ぶ）。端末の時間が 8 時から 10 時台で、その日にまだ送っていないもの。
-- 8 時に送れなかった分（Apple につながらなかったなど）を、9 時・10 時の回でもう一度送れるように、幅をもたせる。
-- 今いるふたり（解除中でない）の、付き合いはじめた日と、足した記念日をいっしょに返す。何を送るかは notify が決める。
-- 宛先の順に most 台ずつ（続きは、さいごの宛先を after_token に入れて呼ぶ）
create function public.notify_due(after_token text, most integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  with due as (
    select d.token, d.platform, d.lang, public.local_now(d.tz)::date as today, c.id as couple_id, c.start_date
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
    'token', due.token, 'platform', due.platform, 'lang', due.lang, 'today', due.today, 'start', due.start_date,
    'days', (select coalesce(jsonb_agg(jsonb_build_object('title', e.title, 'date', e.date) order by e.date, e.created_at), '[]'::jsonb)
             from public.entries e
             where e.couple_id = due.couple_id and e.section = 'anniversary' and e.date <= due.today)
  ) order by due.token), '[]'::jsonb)
  from due;
$$;

-- 送れた端末に印をつけ（sent：宛先 → その端末の日付）、もうない宛先（gone）を消す
create function public.notify_done(sent jsonb, gone jsonb) returns void
language sql security definer set search_path = '' as $$
  update public.device_tokens d set sent_on = s.value::date from jsonb_each_text(sent) s where d.token = s.key;
  delete from public.device_tokens where token in (select jsonb_array_elements_text(gone));
$$;

revoke execute on function public.local_now(text), public.save_device(text, text, text, text), public.drop_device(text),
  public.notify_due(text, integer), public.notify_done(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.save_device(text, text, text, text), public.drop_device(text) to authenticated;
grant execute on function public.local_now(text), public.notify_due(text, integer), public.notify_done(jsonb, jsonb) to service_role;

-- notify を1回呼ぶ（時計が1時間ごとに呼ぶ。URL と鍵は purge と同じ Vault の2つ。20261206130000_purge_daily.sql）。
-- 確かめるときは SQL Editor で select private.notify_now(); → 答えは net._http_response
create function private.notify_now() returns bigint
language plpgsql set search_path = '' as $$
declare
  url text := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url');
  key text := (select decrypted_secret from vault.decrypted_secrets where name = 'purge_key');
begin
  if url is null or key is null then
    raise exception 'notify_not_configured'
      using hint = 'Vault に project_url と purge_key を入れる（docs/supabase-setup.md の 7）';
  end if;
  return net.http_post(
    url := rtrim(url, '/') || '/functions/v1/notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', key),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
end $$;
revoke execute on function private.notify_now() from public, anon, authenticated;

-- 毎時 0 分。30 分ずれた時間帯（インドなど）では 8:30 に届く
select cron.schedule('paratrail-notify', '0 * * * *', 'select private.notify_now()');
