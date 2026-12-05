-- Paratrail のデータベースの土台（Phase 2 の 3。設計書 §4.2・§4.3）。
-- 何組が使っても、となりの組のものは読めない・足せない・なおせない・消せない。
-- 記録・ひとこと・気分は、はじめから「ふたり（couple）」に入れる。どの決まりも my_couple() を使う。
-- ペアを作る・入る・解除するなどの関数は 5・7、写真の置き場は 4、相手への知らせは 6 で足す。

-- 1) ふたり・メンバー・招待コード ------------------------------------------------

create table public.couples (
  id uuid primary key default gen_random_uuid(),
  start_date date,                       -- 離陸の日（付き合った日）。ふたりともなおせる（5 の関数で）
  start_date_prev date,                  -- なおす前の日付（「前の日付に戻す」用。B5）
  start_date_changed_at timestamptz,     -- なおした日時（30日すぎたら戻すボタンを出さない）
  start_date_changed_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  closing_at timestamptz,                -- ペア解除した日時（null なら使っている）
  purge_after timestamptz                -- この日時をすぎたら全部消す（解除から30日）
);

create table public.couple_members (
  couple_id uuid not null references public.couples on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,                   -- 解除・退会した日時
  primary key (couple_id, user_id)
);
-- 1人が同時に入れるふたりは1つだけ（同時に2か所から入ろうとしても、ここで止まる）
create unique index one_active_couple on public.couple_members (user_id) where left_at is null;

create table public.invites (
  code text primary key,                 -- 8文字（まぎらわしい 0 O 1 I をのぞいた 32 種類）。XXXX-XXXX と見せる
  couple_id uuid not null references public.couples on delete cascade,
  created_by uuid not null references auth.users on delete cascade,
  expires_at timestamptz not null,       -- 7日
  used_by uuid references auth.users on delete set null,
  used_at timestamptz
);
create index invites_couple on public.invites (couple_id);

-- 招待コードの当てずっぽう対策（1時間に10回まちがえたら止める。5 の関数が使う）
create table public.join_attempts (
  user_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now()
);
create index join_attempts_user_at on public.join_attempts (user_id, at);

-- 今いるふたり（ログインしていない・どこにも入っていない・解除中なら null）。
-- security definer：決まり（RLS）の中から呼んでも、メンバーの表の決まりを回らない
create function public.my_couple() returns uuid
language sql stable security definer set search_path = '' as $$
  select m.couple_id
  from public.couple_members m join public.couples c on c.id = m.couple_id
  where m.user_id = auth.uid() and m.left_at is null and c.closing_at is null
$$;

-- 2) プロフィール ------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null default ''
);

-- アカウントができたらプロフィールも作る。名前はメールから作らない（Apple の「メールを非公開」だと変な名前になる。§2.3 の 11）。
-- Apple が最初の1回だけ渡す名前があればそれを、なければ空（最初の画面で聞く）
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), nullif(trim(new.raw_user_meta_data ->> 'name'), ''), ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3) 記録・ひとこと・気分 ------------------------------------------------------
-- couple_id はアプリが必ず書く（書かないと止まる）。今いるふたりでないと決まりで止まる。
-- 自動で入れないのは、解除して別のふたりに入ったあとに、前のふたりで書いてまだ送れていなかったもの（outbox）や、
-- バックアップから戻すものが、新しいふたりのほうに入ってしまわないようにするため
-- 書いた人（author・user_id）は auth.users が消えたら消える（退会の作業の最後の安全網。§2.3 の 8）

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples on delete cascade,
  section text not null check (section in ('place','like','wish','gift','dislike','value','anniversary','hero','secret')),
  category text,
  title text not null default '',
  body text not null default '',
  date date,
  lat double precision,
  lng double precision,
  photo text,
  more_photos jsonb,
  song jsonb,
  photo_credit jsonb,                    -- Wikipedia などから入れた表紙の写真の作者・ライセンス（§8.5。Phase 3）
  author uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index entries_couple on public.entries (couple_id, created_at);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples on delete cascade,
  entry_id uuid not null references public.entries on delete cascade,
  body text not null,
  author uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create index comments_couple on public.comments (couple_id, created_at);
create index comments_entry on public.comments (entry_id);

create table public.moods (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  level int not null check (level between 1 and 5),
  note text not null default '',
  shared boolean not null default false,
  created_at timestamptz not null default now()
);
create index moods_couple on public.moods (couple_id, date);

-- 4) なおすときの決まり（トリガー） ----------------------------------------------

-- ふたり・書いた人・作った日時は、なおすときに変えられない（§2.3 の 6）。同じ値を送ってくるのはかまわない
create function public.keep_owner() returns trigger
language plpgsql set search_path = '' as $$
declare
  who text := case when tg_table_name = 'moods' then 'user_id' else 'author' end;
begin
  if new.id is distinct from old.id
     or new.couple_id is distinct from old.couple_id
     or new.created_at is distinct from old.created_at
     or (to_jsonb(new) ->> who) is distinct from (to_jsonb(old) ->> who) then
    raise exception 'id・couple_id・書いた人・created_at は変えられません' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger keep_owner before update on public.entries for each row execute function public.keep_owner();
create trigger keep_owner before update on public.comments for each row execute function public.keep_owner();
create trigger keep_owner before update on public.moods for each row execute function public.keep_owner();

-- 書いた本人でない人が記録をなおせるのは2つだけ（§2.3 の 5）：
--  ・相手の「行きたいところ」を「行った！」で「過ごした場所」にする：変わるのは種類・日付・本文・写真だけ
--  ・Values のお題の名前：変わるのは名前だけ
-- ほかの欄を送ってきても元のままにする（アプリが記録をまるごと送っても困らないように）。ほかの種類に変えるのは止める
create function public.entries_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  me uuid := auth.uid();
  keep public.entries := old;
begin
  new.updated_at := now();
  if me is null or old.author = me then
    return new;
  end if;
  if old.section = 'wish' and new.section = 'place' then
    keep.section := 'place';
    keep.date := new.date;
    keep.body := new.body;
    keep.photo := new.photo;
    keep.more_photos := new.more_photos;
  elsif old.section = 'value' and new.section = 'value' then
    keep.title := new.title;
  else
    raise exception '相手の記録は、行きたいところを「行った！」にするか、お題の名前しかなおせません' using errcode = '42501';
  end if;
  keep.updated_at := now();
  return keep;
end $$;
create trigger entries_guard before update on public.entries for each row execute function public.entries_guard();

-- 5) だれが何をできるか（RLS と権限） ---------------------------------------------
-- 決まり（policy）は OR でつながるので、表ごと・操作ごとに1つにする。my_couple() は (select …) で1回だけ呼ぶ

alter table public.couples enable row level security;
alter table public.couple_members enable row level security;
alter table public.invites enable row level security;
alter table public.join_attempts enable row level security;
alter table public.profiles enable row level security;
alter table public.entries enable row level security;
alter table public.comments enable row level security;
alter table public.moods enable row level security;

-- 権限も絞る（決まりとの二重の守り）。ログインしていない人は何もできない。
-- ふたり・メンバー・招待コード・当てずっぽう対策は、読むだけ（書くのは 5・7 の関数だけ）
revoke all on public.couples, public.couple_members, public.invites, public.join_attempts,
  public.profiles, public.entries, public.comments, public.moods from anon, authenticated;
grant all on public.couples, public.couple_members, public.invites, public.join_attempts,
  public.profiles, public.entries, public.comments, public.moods to service_role;
grant select on public.couples, public.couple_members, public.invites to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.entries, public.moods to authenticated;
grant select, insert, delete on public.comments to authenticated;
revoke execute on function public.my_couple() from public, anon;
grant execute on function public.my_couple() to authenticated, service_role;
revoke execute on function public.handle_new_user(), public.keep_owner(), public.entries_guard() from public, anon, authenticated;

-- ふたり・メンバー・招待コード：自分のふたりの分だけ読める
create policy "couples read own" on public.couples for select to authenticated
  using (id = (select public.my_couple()));
create policy "members read own couple" on public.couple_members for select to authenticated
  using (couple_id = (select public.my_couple()));
create policy "invites read own couple" on public.invites for select to authenticated
  using (couple_id = (select public.my_couple()));
-- join_attempts は決まりなし（だれも読めない・書けない。関数だけ）

-- プロフィール：自分と、今の相手だけ読める（§2.3 の 1）。書けるのは自分の分だけ
create policy "profiles read me and partner" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or id in (
    select m.user_id from public.couple_members m
    where m.couple_id = (select public.my_couple()) and m.left_at is null));
create policy "profiles insert own" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "profiles update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- 記録：自分のふたりの分だけ。自分だけの記録（secret）は書いた本人だけ（§2.3 の 2）
create policy "entries read own couple" on public.entries for select to authenticated
  using (couple_id = (select public.my_couple()) and (section <> 'secret' or author = (select auth.uid())));
create policy "entries insert own" on public.entries for insert to authenticated
  with check (couple_id = (select public.my_couple()) and author = (select auth.uid()));
-- なおす：本人。相手の分は「行きたいところ」と「お題」だけ（中身は entries_guard が絞る）
create policy "entries update" on public.entries for update to authenticated
  using (couple_id = (select public.my_couple()) and (author = (select auth.uid()) or section in ('wish', 'value')))
  with check (couple_id = (select public.my_couple()));
-- 消す：本人。お題（value）はふたりどちらでも（お題ごと消すため）
create policy "entries delete" on public.entries for delete to authenticated
  using (couple_id = (select public.my_couple()) and (author = (select auth.uid()) or section = 'value'));

-- ひとこと：自分のふたりの、読める記録についたものだけ（§2.3 の 3。相手の secret にはつけられない）
create policy "comments read own couple" on public.comments for select to authenticated
  using (couple_id = (select public.my_couple())
         and exists (select 1 from public.entries e where e.id = entry_id));
create policy "comments insert own" on public.comments for insert to authenticated
  with check (couple_id = (select public.my_couple()) and author = (select auth.uid())
              and exists (select 1 from public.entries e where e.id = entry_id and e.couple_id = comments.couple_id));
create policy "comments delete own" on public.comments for delete to authenticated
  using (couple_id = (select public.my_couple()) and author = (select auth.uid()));

-- 気分：自分のふたりの中の、自分の分と、相手が共有した分（§2.3 の 4）
create policy "moods read own couple" on public.moods for select to authenticated
  using (couple_id = (select public.my_couple()) and (user_id = (select auth.uid()) or shared));
create policy "moods insert own" on public.moods for insert to authenticated
  with check (couple_id = (select public.my_couple()) and user_id = (select auth.uid()));
create policy "moods update own" on public.moods for update to authenticated
  using (couple_id = (select public.my_couple()) and user_id = (select auth.uid()))
  with check (couple_id = (select public.my_couple()) and user_id = (select auth.uid()));
create policy "moods delete own" on public.moods for delete to authenticated
  using (couple_id = (select public.my_couple()) and user_id = (select auth.uid()));
