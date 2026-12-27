-- 運営者からのお知らせ（サービスの終了・大きな不具合など。設計書 §4.10・§12.1、書き方は docs/supabase-setup.md の 14）。
--  ・書くのは運営者だけ（Supabase の画面か SQL Editor）。アプリからは読むだけ
--  ・読めるのは、ログインした人が、公開したもの（published）を、出す期間（starts_at〜ends_at）のあいだだけ
--  ・だれが読んだかは残さない（見た印は、その人の端末の中だけ）
-- 言語を足すときは、列（title_◯◯・body_◯◯）を足す。アプリは、その言語が空なら英語を出す（www/js/announce.js）

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  published boolean not null default false,          -- 書きおえたら true（書きかけが出ないように、はじめは false）
  starts_at timestamptz not null default now(),
  ends_at timestamptz,                               -- 空なら、消すか published を外すまで
  title_ja text not null default '',
  body_ja text not null default '',
  title_en text not null default '',
  body_en text not null default '',
  title_ko text not null default '',
  body_ko text not null default '',
  constraint announcements_period check (ends_at is null or ends_at > starts_at),
  -- 日本語と英語がそろわないと公開できない（韓国語が空なら英語が出る）
  constraint announcements_filled check (not published or (btrim(title_ja) <> '' and btrim(body_ja) <> '' and btrim(title_en) <> '' and btrim(body_en) <> ''))
);
alter table public.announcements enable row level security;
revoke all on public.announcements from public, anon, authenticated;
grant select on public.announcements to authenticated;
grant all on public.announcements to service_role;

create policy "announcements read" on public.announcements for select to authenticated
  using (published and starts_at <= now() and (ends_at is null or ends_at > now()));
