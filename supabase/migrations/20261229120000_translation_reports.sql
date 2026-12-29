-- 「訳がおかしい」の知らせ（設計書 §3.7。読み方は docs/supabase-setup.md の 15）。
--  ・アプリからは、下の関数で自分の分を足すだけ。だれも読めない・なおせない（読むのは運営者が Supabase の画面で）
--  ・ふたりの組には入れない。ペアを解除しても残り、退会すると消える（on delete cascade）
--  ・1人 24 時間に 20 件まで。1年たった知らせは、毎日の時計が消す
create table public.translation_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  lang text not null check (lang ~ '^[a-z]{2,3}$'),                       -- 表示の言語
  version text not null check (char_length(version) <= 40),               -- アプリの版（1.0 (12) など。ブラウザは web）
  screens text not null check (char_length(screens) <= 200),              -- さっき開いていた画面の名前（古い順。map > more/like など）
  wrong text not null check (char_length(wrong) between 1 and 500),       -- おかしい文
  better text not null default '' check (char_length(better) <= 500),     -- こう直したらいい（任意）
  done boolean not null default false                                     -- 運営者のメモ：直したら true
);
create index translation_reports_user on public.translation_reports (user_id, created_at desc);
alter table public.translation_reports enable row level security;
revoke all on public.translation_reports from public, anon, authenticated;
grant select, insert, update, delete on public.translation_reports to service_role;

create function public.report_translation(lang text, version text, screens text, wrong text, better text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := auth.uid();
begin
  if who is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  -- 同じ人が同時に送っても、数をこえないように1つずつ
  perform pg_advisory_xact_lock(hashtextextended('translation_reports:' || who::text, 0));
  if (select count(*) from public.translation_reports r where r.user_id = who and r.created_at > now() - interval '24 hours') >= 20 then
    raise exception 'too_many_reports';
  end if;
  insert into public.translation_reports (user_id, lang, version, screens, wrong, better)
    values (who, report_translation.lang, coalesce(report_translation.version, ''), coalesce(report_translation.screens, ''),
            btrim(report_translation.wrong), btrim(coalesce(report_translation.better, '')));
end $$;
revoke execute on function public.report_translation(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.report_translation(text, text, text, text, text) to authenticated;

-- 毎日 18:30 UTC（日本時間の 3:30）
select cron.schedule('paratrail-translation-reports', '30 18 * * *',
  $$delete from public.translation_reports where created_at < now() - interval '1 year'$$);
