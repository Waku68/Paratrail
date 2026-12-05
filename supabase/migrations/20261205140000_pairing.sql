-- ペアの関数（Phase 2 の 5。設計書 §4.4・B5）。アプリは表を直接さわらず、これを呼ぶ（POST /rest/v1/rpc/<名前>）。
--  ・create_couple(first_date)    ふたりの場所を作る（1人のまま書き始められる）
--  ・make_invite()                招待コードを作る（作り直すと前のは使えない。7日で切れる。1回きり）
--  ・peek_invite(invite_code)     入る前に「◯◯さんとペアになりますか？」を出すための、相手の名前
--  ・join_couple(invite_code)     招待コードで入る
--  ・set_start_date(new_date)     付き合った日をなおす（ふたりとも。前の日付を覚えておく）
--  ・revert_start_date()          30日のあいだ、前の日付に戻す
-- うまくいかないときの理由は、アプリが訳して出すキーで返す：
--  ・peek_invite・join_couple は {"error": "<キー>"} を返す（まちがえた回数を数えるため。エラーにすると数えた行も消える）
--  ・ほかは、キーをメッセージにしたエラー（P0001）
-- キー：not_signed_in・already_in_couple・not_in_couple・couple_full・too_many_tries・invite_invalid・own_couple・has_records・revert_unavailable

-- 招待コード：8文字。まぎらわしい 0 O 1 I をのぞいた 32 種類（256 は 32 で割り切れるので、かたよらない）
create function public.new_invite_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  abc constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  b bytea := extensions.gen_random_bytes(8);
  s text := '';
begin
  for i in 0..7 loop
    s := s || substr(abc, get_byte(b, i) % 32 + 1, 1);
  end loop;
  return s;
end $$;

-- 入れられた文字をそろえる（小文字・ハイフン・空白はかまわない）
create function public.clean_invite_code(invite_code text) returns text
language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(invite_code, ''), '[^0-9A-Za-z]', '', 'g'))
$$;

create function public.me() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  return auth.uid();
end $$;

create function public.active_members(c uuid) returns int
language sql stable set search_path = '' as $$
  select count(*)::int from public.couple_members where couple_id = c and left_at is null
$$;

-- 1時間に10回まちがえたら、しばらく受けつけない（当てずっぽう対策）
create function public.too_many_tries(who uuid) returns boolean
language sql stable set search_path = '' as $$
  select count(*) >= 10 from public.join_attempts where user_id = who and at > now() - interval '1 hour'
$$;

-- 使える招待コード（なければ null）。ロックして返す（同時に入ろうとしても1人ずつ）
-- 引数の名前を列の名前（code）とちがうものにする（SQL の関数では列が優先されて、どのコードにも当たってしまう）
create function public.usable_invite(wanted text) returns public.invites
language sql volatile set search_path = '' as $$
  select i.* from public.invites i join public.couples c on c.id = i.couple_id
  where i.code = wanted and i.used_at is null and i.expires_at > now() and c.closing_at is null
  for update of i
$$;

create function public.create_couple(first_date date default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := public.me();
  made uuid;
begin
  if exists (select 1 from public.couple_members where user_id = who and left_at is null) then
    raise exception 'already_in_couple';
  end if;
  insert into public.couples (start_date) values (first_date) returning couples.id into made;
  insert into public.couple_members (couple_id, user_id) values (made, who);
  return made;
exception when unique_violation then
  raise exception 'already_in_couple';   -- 同時に2回押した
end $$;

create function public.make_invite() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := public.me();
  c uuid := public.my_couple();
  inv public.invites;
begin
  if c is null then
    raise exception 'not_in_couple';
  end if;
  perform 1 from public.couples where id = c for update;
  if public.active_members(c) >= 2 then
    raise exception 'couple_full';
  end if;
  delete from public.invites where couple_id = c and used_at is null;   -- 前のコードは使えなくする
  loop
    begin
      insert into public.invites (code, couple_id, created_by, expires_at)
      values (public.new_invite_code(), c, who, now() + interval '7 days')
      returning * into inv;
      exit;
    exception when unique_violation then
      -- 同じコードがすでにあった（32^8 なので、まずない）。作り直す
    end;
  end loop;
  return jsonb_build_object('code', inv.code, 'expires_at', inv.expires_at);
end $$;

create function public.peek_invite(invite_code text) returns jsonb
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

create function public.join_couple(invite_code text) returns jsonb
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
    if exists (select 1 from public.entries where couple_id = mine)
       or exists (select 1 from public.comments where couple_id = mine)
       or exists (select 1 from public.moods where couple_id = mine)
       or exists (select 1 from storage.objects where bucket_id in ('photos', 'secret') and (storage.foldername(name))[1] = mine::text) then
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

create function public.set_start_date(new_date date) returns public.couples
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
  set start_date_prev = start_date, start_date = new_date, start_date_changed_at = now(), start_date_changed_by = who
  where id = c and start_date is distinct from new_date;
  select * into result from public.couples where id = c;
  return result;
end $$;

create function public.revert_start_date() returns public.couples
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
  set start_date = start_date_prev, start_date_prev = null, start_date_changed_at = now(), start_date_changed_by = who
  where id = c and start_date_prev is not null and start_date_changed_at > now() - interval '30 days'
  returning * into result;
  if result.id is null then
    raise exception 'revert_unavailable';
  end if;
  return result;
end $$;

-- 呼べるのはログインした人だけ（Supabase は新しい関数を anon にも呼べるようにするので、外してから与える）。
-- 中で使うだけの関数は、だれにも与えない
revoke execute on function public.new_invite_code(), public.clean_invite_code(text), public.me(), public.active_members(uuid),
  public.too_many_tries(uuid), public.usable_invite(text),
  public.create_couple(date), public.make_invite(), public.peek_invite(text), public.join_couple(text),
  public.set_start_date(date), public.revert_start_date()
  from public, anon, authenticated;
grant execute on function public.create_couple(date), public.make_invite(), public.peek_invite(text), public.join_couple(text),
  public.set_start_date(date), public.revert_start_date()
  to authenticated;
