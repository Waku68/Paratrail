-- 審査用のコード（設計書 §5.3・§9.1 の 2.1）。Apple の審査の人が「ふたり」の状態を見られるようにする。
-- 審査の人は、ふつうの招待コードの欄に審査用のコード（12文字。ふつうの招待コードは8文字なので重ならない）を入れる。
-- 入れるたびに、新しいふたりを作って、審査の人と「審査用の相手」を入れ、サンプルの記録・ひとこと・気分を写す。
--  ・審査用の相手：管理用のアカウント1つ（ユーザーがダッシュボードで作る。アプリのログインは Apple だけなので、入れない）。
--    何組にも入れるように、そのメンバーの行だけ「1人1つ」（one_active_couple）から外す（印の欄 review_partner は関数だけが書く）
--  ・コード：ハッシュだけを覚える（review_code_new が1回だけ見せる）。何回でも使える。止められる・期限をつけられる
--  ・サンプル：review_entries・review_comments・review_moods（ユーザーが SQL Editor で入れる。リポジトリには置かない）
--  ・サンプルの写真：photos の review/ に1回だけ置く（SQL ではファイルを写せない）。読めるのは審査用のふたりの人だけ。
--    消す決まりは今のまま（今のふたりの自分のフォルダだけ）なので、審査の人は消せない。片づけ（purge）も消さない
--  ・片づけ：review_close() が審査用のふたりを「解除・すぐ消してよい」にする → 次の purge が写真ごと消す
-- コードの値・サンプルの中身・相手の ID は、ここにもテストにも書かない（Supabase の中だけ。docs/supabase-setup.md の 10）。
-- 表と、手入れ用の関数（review_setup・review_code_new・review_code_stop・review_close）は service だけ。アプリからは使えない。

-- 1) 審査用の相手の行だけ「1人1つ」から外す ------------------------------------------------

alter table public.couple_members add column review_partner boolean not null default false;
drop index public.one_active_couple;
create unique index one_active_couple on public.couple_members (user_id) where left_at is null and not review_partner;

-- 審査が終わって片づけたふたり（「元に戻す」はできない。restore_couple は unpair だけ）
alter table public.couples drop constraint couples_closing_reason_check;
alter table public.couples add constraint couples_closing_reason_check
  check (closing_reason in ('unpair', 'account_deleted', 'review_ended'));

-- 2) 設定・コード・サンプル（だれも読めない表。service と、SQL Editor だけ） ----------------------

-- 1行だけ。相手がいなければ、どのコードも使えない
create table public.review_config (
  id boolean primary key default true check (id),
  partner uuid references auth.users on delete set null,
  start_days_ago int not null default 400 check (start_days_ago >= 0)
);

create table public.review_codes (
  code_hash text primary key,
  note text not null default '',
  enabled boolean not null default true,
  expires_at timestamptz,
  uses int not null default 0,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

-- data は記録の欄（section・title・body・category・lat・lng・photo・more_photos・song・photo_credit など）。
-- id・couple_id・author・created_at は写すときに決める。days_ago があれば date は「今日の days_ago 日前」。
-- 写真は review/<名前>.jpg だけ（ふたりのフォルダの写真は、ほかのふたりから読めない）。名前は英数字・-・_ で 64 字まで。
-- 記録の表の写真の決まり（photo_path_ok。下の 5 で review/ を足す）と同じ形にして、まちがった名前はここで止める
-- （審査の人がコードを入れたときに止まらないように）
create table public.review_entries (
  id int generated always as identity primary key,
  by_partner boolean not null default true,
  days_ago int check (days_ago >= 0),
  data jsonb not null check (jsonb_typeof(data) = 'object'
    and coalesce(data ->> 'photo', 'review/x.jpg') ~ '^review/[A-Za-z0-9_-]{1,64}\.jpg$'
    and coalesce(jsonb_typeof(data -> 'more_photos'), 'null') in ('array', 'null')
    and not jsonb_path_exists(data, '$.more_photos[*] ? (@.type() != "string" || !(@ like_regex "^review/[A-Za-z0-9_-]{1,64}[.]jpg$"))'))
);

create table public.review_comments (
  id int generated always as identity primary key,
  entry int not null references public.review_entries on delete cascade,
  by_partner boolean not null default true,
  body text not null
);

create table public.review_moods (
  id int generated always as identity primary key,
  by_partner boolean not null default true,
  days_ago int not null default 0 check (days_ago >= 0),
  level int not null check (level between 1 and 5),
  note text not null default '',
  shared boolean not null default true
);

alter table public.review_config enable row level security;
alter table public.review_codes enable row level security;
alter table public.review_entries enable row level security;
alter table public.review_comments enable row level security;
alter table public.review_moods enable row level security;
revoke all on public.review_config, public.review_codes, public.review_entries, public.review_comments, public.review_moods
  from anon, authenticated;
grant all on public.review_config, public.review_codes, public.review_entries, public.review_comments, public.review_moods
  to service_role;

-- 3) 中で使う関数 ----------------------------------------------------------------

create function public.review_code_hash(code text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(public.clean_invite_code(code), 'sha256'), 'hex')
$$;

-- 使える審査用のコード（なければ null）。相手が決まっていて、入る人が相手その人でないこと。
-- ロックして返す（使った回数を数えるため）
create function public.usable_review_code(wanted text, who uuid) returns public.review_codes
language sql volatile set search_path = '' as $$
  select r.* from public.review_codes r
  where length(public.clean_invite_code(wanted)) = 12 and r.code_hash = public.review_code_hash(wanted)
    and r.enabled and (r.expires_at is null or r.expires_at > now())
    and exists (select 1 from public.review_config g where g.partner is not null and g.partner <> who)
  for update of r
$$;

-- そのふたりに、記録・ひとこと・気分・写真があるか（1人だけのふたりを消して入ってよいか）
create function public.couple_has_records(c uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.entries where couple_id = c)
      or exists (select 1 from public.comments where couple_id = c)
      or exists (select 1 from public.moods where couple_id = c)
      or exists (select 1 from storage.objects where bucket_id in ('photos', 'secret') and (storage.foldername(name))[1] = c::text)
$$;

-- 審査用のコードで入る：新しいふたりを作って、審査の人と相手を入れ、サンプルを写す。
-- すでにふたりがある人は、ふつうの招待コードと同じ（相手がいれば already_in_couple、1人だけで中が空なら消す、記録があれば has_records）
create function public.join_review(who uuid, code text) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare
  partner uuid := (select g.partner from public.review_config g);
  back int := (select g.start_days_ago from public.review_config g);   -- 付き合いはじめた日を何日前にするか
  mine uuid;
  made uuid;
  ids jsonb := '{}';
  s record;
  e public.entries;
begin
  select couple_id into mine from public.couple_members where user_id = who and left_at is null;
  if mine is not null then
    perform 1 from public.couples where id = mine for update;
    if public.active_members(mine) >= 2 then
      return jsonb_build_object('error', 'already_in_couple');
    end if;
    if public.couple_has_records(mine) then
      return jsonb_build_object('error', 'has_records');
    end if;
    delete from public.couples where id = mine;
  end if;
  begin
    insert into public.couples (start_date) values (current_date - back) returning id into made;
    insert into public.couple_members (couple_id, user_id) values (made, who);
    insert into public.couple_members (couple_id, user_id, review_partner) values (made, partner, true);
  exception when unique_violation then
    return jsonb_build_object('error', 'already_in_couple');   -- 同時にほかのふたりにも入った
  end;
  -- 記録（clock_timestamp で、サンプルの並びのとおりに作った日時をずらす）
  for s in select * from public.review_entries order by id loop
    e := jsonb_populate_record(null::public.entries, s.data);
    e.id := gen_random_uuid();
    e.couple_id := made;
    e.title := coalesce(e.title, '');   -- 欄ごと入れるので、表の default（''）は効かない
    e.body := coalesce(e.body, '');
    e.author := case when s.by_partner then partner else who end;
    e.created_at := clock_timestamp() - make_interval(days => coalesce(s.days_ago, 0));
    e.updated_at := e.created_at;
    if s.days_ago is not null then
      e.date := current_date - s.days_ago;
    end if;
    insert into public.entries select e.*;
    ids := ids || jsonb_build_object(s.id::text, e.id);
  end loop;
  insert into public.comments (couple_id, entry_id, body, author, created_at)
  select made, (ids ->> c.entry::text)::uuid, c.body, case when c.by_partner then partner else who end, clock_timestamp()
  from public.review_comments c order by c.id;
  insert into public.moods (couple_id, user_id, date, level, note, shared)
  select made, case when m.by_partner then partner else who end, current_date - m.days_ago, m.level, m.note, m.shared
  from public.review_moods m order by m.id;
  update public.review_codes set uses = uses + 1, last_used_at = now() where code_hash = public.review_code_hash(code);
  return jsonb_build_object('couple_id', made);
end $$;

-- 4) 招待コードの関数に、審査用のコードを足す ----------------------------------------------
-- 中身は 20261205140000_pairing.sql と同じ。ふつうの招待コードに当たらなかったときに、審査用のコードを見るところだけ足した
-- （まちがい・止めたコードは、ふつうと同じ invite_invalid で、まちがいの回数に数える）。create or replace なので、権限はそのまま

create or replace function public.peek_invite(invite_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := public.me();
  inv public.invites;
begin
  if public.too_many_tries(who) then
    return jsonb_build_object('error', 'too_many_tries');
  end if;
  inv := public.usable_invite(public.clean_invite_code(invite_code));
  if inv.code is null then
    -- 審査用のコード：相手の名前を見せるだけ（何も作らない）
    if (public.usable_review_code(invite_code, who)).code_hash is not null then
      return jsonb_build_object('name', (select p.display_name from public.profiles p join public.review_config g on g.partner = p.id));
    end if;
    insert into public.join_attempts (user_id) values (who);
    return jsonb_build_object('error', 'invite_invalid');
  end if;
  if inv.couple_id = public.my_couple() then
    return jsonb_build_object('error', 'own_couple');
  end if;
  if public.active_members(inv.couple_id) >= 2 then
    return jsonb_build_object('error', 'couple_full');
  end if;
  return jsonb_build_object('name', (select display_name from public.profiles where id = inv.created_by));
end $$;

create or replace function public.join_couple(invite_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := public.me();
  inv public.invites;
  mine uuid;
begin
  if public.too_many_tries(who) then
    return jsonb_build_object('error', 'too_many_tries');
  end if;
  inv := public.usable_invite(public.clean_invite_code(invite_code));
  if inv.code is null then
    if (public.usable_review_code(invite_code, who)).code_hash is not null then
      return public.join_review(who, invite_code);
    end if;
    insert into public.join_attempts (user_id) values (who);
    return jsonb_build_object('error', 'invite_invalid');
  end if;
  -- そのふたりの行をロックしてから人数を数える（2人が同時に入ろうとしても3人にならない）
  perform 1 from public.couples where id = inv.couple_id for update;
  select couple_id into mine from public.couple_members where user_id = who and left_at is null;
  if mine = inv.couple_id then
    return jsonb_build_object('error', 'own_couple');
  end if;
  if public.active_members(inv.couple_id) >= 2 then
    return jsonb_build_object('error', 'couple_full');
  end if;
  if mine is not null then
    -- すでに自分のふたりがある：相手がいれば入れない。1人だけで中が空なら消して入る。記録があれば断る（記録ごと持っていくのはあとで）
    perform 1 from public.couples where id = mine for update;
    if public.active_members(mine) >= 2 then
      return jsonb_build_object('error', 'already_in_couple');
    end if;
    if public.couple_has_records(mine) then
      return jsonb_build_object('error', 'has_records');
    end if;
    delete from public.couples where id = mine;
  end if;
  begin
    insert into public.couple_members (couple_id, user_id) values (inv.couple_id, who);
  exception when unique_violation then
    return jsonb_build_object('error', 'already_in_couple');   -- 同時にほかのふたりにも入った
  end;
  update public.invites set used_by = who, used_at = now() where code = inv.code;
  delete from public.invites where couple_id = inv.couple_id and used_at is null;   -- ふたりがそろったので、ほかのコードは使えなくする
  return jsonb_build_object('couple_id', inv.couple_id);
end $$;

-- 5) サンプルの写真（photos の review/）：読めるのは、今のふたりが審査用のふたりの人だけ ------------------
-- メンバーの表は、決まりで今のふたりの分だけ見える（相手の行に review_partner の印がある）

create policy "photos read review samples" on storage.objects for select to authenticated
  using (bucket_id = 'photos'
         and (storage.foldername(name))[1] = 'review'
         and exists (select 1 from public.couple_members m
                     where m.couple_id = (select public.my_couple()) and m.review_partner and m.left_at is null));

-- 記録の表の写真の決まり（20261210120000_photo_quota.sql の photo_path_ok。entries_photo_path・entries_more_photos_path が使う）に、
-- サンプルの写真 review/<名前>.jpg を足す（join_review がサンプルの記録をそのまま写すため）。
-- review/ に置けるのは何でもできる鍵だけで、読めるのは審査用のふたりの人だけ。ほかの人が記録に書いても、写真は出ない。
-- create or replace なので、権限（authenticated に与えたもの）はそのまま
create or replace function public.photo_path_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p ~ '^(secret/)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9_-]{1,64}\.jpg$'
      or p ~ '^review/[A-Za-z0-9_-]{1,64}\.jpg$'
$$;

-- 6) 手入れ用（service と SQL Editor だけ。docs/supabase-setup.md の 10） ----------------------------

-- 審査用の相手を決める（ダッシュボードで作った管理用のアカウント）。名前は審査の人の画面に出る
create function public.review_setup(partner_id uuid, partner_name text, start_days int default 400) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.users u where u.id = partner_id) then
    raise exception 'review_partner_not_found';
  end if;
  insert into public.review_config (id, partner, start_days_ago) values (true, partner_id, start_days)
  on conflict (id) do update set partner = excluded.partner, start_days_ago = excluded.start_days_ago;
  insert into public.profiles (id, display_name) values (partner_id, partner_name)
  on conflict (id) do update set display_name = excluded.display_name;
end $$;

-- 新しい審査用のコードを作って、1回だけ見せる（覚えるのはハッシュだけ。なくしたら作りなおす）。XXXX-XXXX-XXXX
create function public.review_code_new(memo text default '', valid_for interval default null) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  code text;
begin
  loop
    code := public.new_invite_code() || left(public.new_invite_code(), 4);
    begin
      insert into public.review_codes (code_hash, note, expires_at)
      values (public.review_code_hash(code), memo, case when valid_for is null then null else now() + valid_for end);
      exit;
    exception when unique_violation then
      -- 同じコードがすでにあった（32^12 なので、まずない）。作り直す
    end;
  end loop;
  return substr(code, 1, 4) || '-' || substr(code, 5, 4) || '-' || substr(code, 9, 4);
end $$;

-- 審査用のコードを止める（code を渡せばそれだけ、渡さなければ全部）。止めた数を返す
create function public.review_code_stop(code text default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  update public.review_codes set enabled = false
  where enabled and (code is null or code_hash = public.review_code_hash(code));
  get diagnostics n = row_count;
  return n;
end $$;

-- 審査用のふたりを片づける：使っているふたりは「解除・すぐ消してよい」に、解除ずみ（30日待ち）のふたりも「すぐ消してよい」にする。
-- 実際に消すのは次の purge（毎日。すぐなら select private.purge_now();）。審査の人が上げた写真も、そこで消える。
-- older_than を渡すと、それより前に作ったふたりだけ。片づけたふたりの数を返す
create function public.review_close(older_than interval default interval '0') returns int
language plpgsql security definer set search_path = '' as $$
declare
  t timestamptz := now();
  open_ids uuid[];
  closed_ids uuid[];
begin
  select coalesce(array_agg(k.id), '{}') into open_ids from public.couples k
  where k.closing_at is null and k.created_at <= t - older_than
    and exists (select 1 from public.couple_members m where m.couple_id = k.id and m.review_partner);
  update public.couples set closing_at = t, purge_after = t, closing_reason = 'review_ended' where id = any (open_ids);
  update public.couple_members set left_at = t, wants_back = false where couple_id = any (open_ids) and left_at is null;
  delete from public.invites where couple_id = any (open_ids) and used_at is null;
  select coalesce(array_agg(k.id), '{}') into closed_ids from public.couples k
  where k.closing_at is not null and k.purge_after > t and k.created_at <= t - older_than
    and exists (select 1 from public.couple_members m where m.couple_id = k.id and m.review_partner);
  update public.couples set purge_after = t where id = any (closed_ids);
  return cardinality(open_ids) + cardinality(closed_ids);
end $$;

revoke execute on function public.review_code_hash(text), public.usable_review_code(text, uuid), public.couple_has_records(uuid),
  public.join_review(uuid, text), public.review_setup(uuid, text, int), public.review_code_new(text, interval),
  public.review_code_stop(text), public.review_close(interval)
  from public, anon, authenticated;
grant execute on function public.review_setup(uuid, text, int), public.review_code_new(text, interval),
  public.review_code_stop(text), public.review_close(interval)
  to service_role;
