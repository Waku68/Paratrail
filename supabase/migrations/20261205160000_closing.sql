-- ペア解除・元に戻す・自分の分を保存・片づけ・退会の下ごしらえ（Phase 2 の 7。設計書 §4.5・B3）。
--  ・unpair()                     解除。ふたりとも共有の記録が見えなくなり、すぐに新しいふたりを作る・入るができる
--  ・my_closed_couples()          30日のあいだの、解除したふたり（元に戻す・自分の分を保存の画面用）
--  ・restore_couple(couple)       元に戻す。ふたりとも押したら戻る（どちらかが別のふたりに入っていたら戻せない）
--  ・export_mine(couple)          解除したふたりの中の、自分が書いた記録・ひとこと・気分と、自分の写真の場所
-- 片づけ（30日すぎたら全部消す）と退会は Edge Functions（purge・delete-account）が、下の service 用の関数を使う。
-- 写真は SQL では消せない（ファイルが残る。§2.3 の 12）ので、関数が場所を返し、Edge Function が Storage API で消す。
-- 理由のキー（5 と同じ形の P0001）：not_in_couple・restore_unavailable・already_in_couple・partner_moved_on

alter table public.couples add column closing_reason text check (closing_reason in ('unpair', 'account_deleted'));
alter table public.couple_members add column wants_back boolean not null default false;   -- 元に戻すを押した

create function public.unpair() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c uuid := public.my_couple();
  t timestamptz := now();
begin
  perform public.me();
  if c is null then
    raise exception 'not_in_couple';
  end if;
  perform 1 from public.couples where id = c for update;
  update public.couples set closing_at = t, purge_after = t + interval '30 days', closing_reason = 'unpair' where id = c;
  update public.couple_members set left_at = t, wants_back = false where couple_id = c and left_at is null;
  delete from public.invites where couple_id = c and used_at is null;
  return c;
end $$;

-- 解除したときにいた人（left_at が解除の日時と同じ人）
create function public.leavers(c uuid) returns setof uuid
language sql stable set search_path = '' as $$
  select m.user_id from public.couple_members m join public.couples k on k.id = m.couple_id
  where m.couple_id = c and k.closing_at is not null and m.left_at = k.closing_at
$$;

create function public.my_closed_couples() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'couple_id', k.id,
    'closing_at', k.closing_at,
    'purge_after', k.purge_after,
    'restorable', k.closing_reason = 'unpair',
    'i_want_back', m.wants_back,
    'partner_wants_back', exists (select 1 from public.couple_members o where o.couple_id = k.id and o.user_id <> m.user_id and o.left_at = k.closing_at and o.wants_back)
  ) order by k.closing_at desc), '[]'::jsonb)
  from public.couple_members m join public.couples k on k.id = m.couple_id
  where m.user_id = auth.uid() and k.closing_at is not null and m.left_at = k.closing_at and k.purge_after > now()
$$;

create function public.restore_couple(couple uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := public.me();
  k public.couples;
begin
  select * into k from public.couples where id = couple for update;
  if k.id is null or k.closing_at is null or k.closing_reason is distinct from 'unpair' or k.purge_after <= now()
     or who not in (select public.leavers(k.id)) then
    raise exception 'restore_unavailable';
  end if;
  if exists (select 1 from public.couple_members where user_id = who and left_at is null) then
    raise exception 'already_in_couple';
  end if;
  if exists (select 1 from public.couple_members m where m.user_id in (select public.leavers(k.id)) and m.user_id <> who and m.left_at is null) then
    raise exception 'partner_moved_on';
  end if;
  update public.couple_members set wants_back = true where couple_id = k.id and user_id = who;
  if exists (select 1 from public.couple_members where couple_id = k.id and left_at = k.closing_at and not wants_back) then
    return jsonb_build_object('restored', false);   -- 相手が押すのを待つ
  end if;
  update public.couple_members set left_at = null, wants_back = false where couple_id = k.id and left_at = k.closing_at;
  update public.couples set closing_at = null, purge_after = null, closing_reason = null where id = k.id;
  return jsonb_build_object('restored', true);
exception when unique_violation then
  raise exception 'already_in_couple';   -- 同時にほかのふたりにも入った
end $$;

-- 解除したふたり（30日のあいだ）で自分が書いたものだけ。相手の分は入らない
create function public.export_mine(couple uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  who uuid := public.me();
begin
  if not exists (select 1 from public.couples k where k.id = couple and k.closing_at is not null and k.purge_after > now())
     or who not in (select public.leavers(couple)) then
    raise exception 'restore_unavailable';
  end if;
  return jsonb_build_object(
    'entries', coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at) from public.entries e where e.couple_id = couple and e.author = who), '[]'::jsonb),
    'comments', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from public.comments c where c.couple_id = couple and c.author = who), '[]'::jsonb),
    'moods', coalesce((select jsonb_agg(to_jsonb(m) order by m.date) from public.moods m where m.couple_id = couple and m.user_id = who), '[]'::jsonb),
    'photos', coalesce((select jsonb_agg(jsonb_build_object('bucket', o.bucket_id, 'path', o.name) order by o.name) from storage.objects o
                        where o.bucket_id in ('photos', 'secret') and (storage.foldername(o.name))[1] = couple::text
                          and (storage.foldername(o.name))[2] = who::text), '[]'::jsonb)
  );
end $$;

-- 解除したふたり（30日のあいだ）の自分の写真は、本人が読める（自分の分を保存で取ってくるため）。
-- 解除したあとはメンバーの表を決まりの中から読めない（今のふたりの分しか見えない）ので、security definer の関数で見る
create function public.left_recently(folder text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.couple_members m join public.couples k on k.id = m.couple_id
                 where m.user_id = auth.uid() and k.id::text = folder
                   and k.closing_at is not null and m.left_at = k.closing_at and k.purge_after > now())
$$;
create policy "photos read own folder after unpair" on storage.objects for select to authenticated
  using (bucket_id in ('photos', 'secret')
         and (storage.foldername(name))[2] = (select auth.uid())::text
         and public.left_recently((storage.foldername(name))[1]));

-- ここから下は Edge Functions（service の鍵）だけが使う ----------------------------------------

-- 片づけ：30日すぎたふたりと、その中の写真の場所
create function public.purge_due() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('couple_id', k.id, 'photos',
    coalesce((select jsonb_agg(jsonb_build_object('bucket', o.bucket_id, 'path', o.name)) from storage.objects o
              where o.bucket_id in ('photos', 'secret') and (storage.foldername(o.name))[1] = k.id::text), '[]'::jsonb))), '[]'::jsonb)
  from public.couples k where k.purge_after is not null and k.purge_after <= now()
$$;

-- 片づけ：写真を消したあとで、ふたりの行を消す（記録・ひとこと・気分・メンバー・招待コードもいっしょに消える）。
-- あわせて、古いまちがいの記録（1日より前）と、使えなくなった招待コード（切れて・使って7日より前）も消す
create function public.purge_couple(couple uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.couples where id = couple and purge_after is not null and purge_after <= now();
end $$;
create function public.purge_small() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.join_attempts where at < now() - interval '1 day';
  delete from public.invites where coalesce(used_at, expires_at) < now() - interval '7 days';
end $$;

-- 退会：その人の写真の場所（どのふたりの中でも、自分のフォルダ）
create function public.photos_of(who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('bucket', o.bucket_id, 'path', o.name)), '[]'::jsonb) from storage.objects o
  where o.bucket_id in ('photos', 'secret') and (storage.foldername(o.name))[2] = who::text
$$;

-- 退会：アカウントを消す前に、ふたりを片づける。
--  ・今のふたりに相手がいれば「解除中」に（相手は30日のあいだ自分の分を保存できる。元に戻すはできない）
--  ・1人だけのふたりは、すぐ消す（返すのは、消したふたりの ID。写真は先に Edge Function が消している）
--  ・前に解除したふたり（30日のあいだ）も、元に戻せないようにする（自分がいなくなるので）
create function public.close_for_deletion(who uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c uuid;
  t timestamptz := now();
  gone uuid[] := '{}';
begin
  select m.couple_id into c from public.couple_members m where m.user_id = who and m.left_at is null;
  if c is not null then
    perform 1 from public.couples where id = c for update;
    if public.active_members(c) >= 2 then
      update public.couples set closing_at = t, purge_after = t + interval '30 days', closing_reason = 'account_deleted' where id = c;
      update public.couple_members set left_at = t, wants_back = false where couple_id = c and left_at is null;
      delete from public.invites where couple_id = c and used_at is null;
    else
      delete from public.couples where id = c;
      gone := array_append(gone, c);
    end if;
  end if;
  update public.couples k set closing_reason = 'account_deleted'
  where k.closing_at is not null and exists (select 1 from public.couple_members m where m.couple_id = k.id and m.user_id = who);
  return jsonb_build_object('deleted_couples', to_jsonb(gone));
end $$;

-- 1人だけのふたりの写真（退会でふたりごと消す前に、Edge Function が消す）
create function public.solo_photos_of(who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('bucket', o.bucket_id, 'path', o.name)), '[]'::jsonb) from storage.objects o
  join public.couple_members m on m.user_id = who and m.left_at is null and (storage.foldername(o.name))[1] = m.couple_id::text
  where o.bucket_id in ('photos', 'secret') and public.active_members(m.couple_id) < 2
$$;

revoke execute on function public.unpair(), public.leavers(uuid), public.my_closed_couples(), public.restore_couple(uuid),
  public.export_mine(uuid), public.purge_due(), public.purge_couple(uuid), public.purge_small(), public.photos_of(uuid),
  public.close_for_deletion(uuid), public.solo_photos_of(uuid)
  from public, anon, authenticated;
revoke execute on function public.left_recently(text) from public, anon;
grant execute on function public.unpair(), public.my_closed_couples(), public.restore_couple(uuid), public.export_mine(uuid),
  public.left_recently(text)
  to authenticated;
grant execute on function public.purge_due(), public.purge_couple(uuid), public.purge_small(), public.photos_of(uuid),
  public.close_for_deletion(uuid), public.solo_photos_of(uuid)
  to service_role;
