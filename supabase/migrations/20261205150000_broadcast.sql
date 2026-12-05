-- 相手の更新の知らせ（Phase 2 の 6。設計書 §4.7）。
-- 表の変更（postgres_changes）はやめて、データベースから Broadcast を送る。DELETE の知らせに決まり（RLS）が
-- 効かず、全員に届いてしまうため（§2.3 の 9）。
--  ・チャンネル：ふたりごとの非公開チャンネル `couple:<ふたりの ID>`。入れるのは今のふたりの人だけ
--  ・知らせ：イベント `changed`、中身は {table, op, id} だけ（記録の中身は送らない）。受けたアプリは読み直す
--  ・自分だけの記録（secret）・そのひとこと・共有していない気分は送らない
--  ・アプリからは送れない（送る決まりを作らない）

create function public.tell_couple(couple uuid, tbl text, op text, row_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if couple is null then
    return;
  end if;
  perform realtime.send(jsonb_build_object('table', tbl, 'op', op, 'id', row_id), 'changed', 'couple:' || couple::text, true);
exception when others then
  -- 知らせが送れなくても、書きこみは止めない（アプリは 5 分ごと・前に出たときにも読み直す）
  raise warning 'tell_couple: %', sqlerrm;
end $$;

-- 記録・ひとこと・気分
create function public.tell_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r record := coalesce(new, old);
  op text := lower(tg_op);
begin
  if tg_table_name = 'entries' then
    -- 自分だけの記録は送らない（secret から変えた・secret に変えたときは送る：相手の画面から消す・出すため）
    if (new is null or new.section = 'secret') and (old is null or old.section = 'secret') then
      return null;
    end if;
  elsif tg_table_name = 'moods' then
    -- 共有していない気分は送らない（共有をやめたときは送る：相手の画面から消すため）
    if not coalesce(new.shared, false) and not coalesce(old.shared, false) then
      return null;
    end if;
  elsif tg_table_name = 'comments' then
    -- 自分だけの記録についたひとことは送らない
    if exists (select 1 from public.entries e where e.id = r.entry_id and e.section = 'secret') then
      return null;
    end if;
  end if;
  perform public.tell_couple(r.couple_id, tg_table_name, op, r.id::text);
  return null;
end $$;
create trigger tell_change after insert or update or delete on public.entries for each row execute function public.tell_change();
create trigger tell_change after insert or update or delete on public.comments for each row execute function public.tell_change();
create trigger tell_change after insert or update or delete on public.moods for each row execute function public.tell_change();

-- プロフィール（名前）：その人の今のふたりへ
create function public.tell_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.tell_couple(m.couple_id, 'profiles', lower(tg_op), new.id::text)
  from public.couple_members m join public.couples c on c.id = m.couple_id
  where m.user_id = new.id and m.left_at is null and c.closing_at is null;
  return null;
end $$;
create trigger tell_profile after update on public.profiles for each row execute function public.tell_profile();

-- ふたり（付き合った日・解除）とメンバー（相手が入った・出た）
create function public.tell_couple_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r record := coalesce(new, old);
begin
  if tg_table_name = 'couples' then
    perform public.tell_couple(r.id, 'couples', lower(tg_op), r.id::text);
  else
    perform public.tell_couple(r.couple_id, 'couple_members', lower(tg_op), r.user_id::text);
  end if;
  return null;
end $$;
create trigger tell_couple_row after update on public.couples for each row execute function public.tell_couple_row();
create trigger tell_couple_row after insert or update or delete on public.couple_members for each row execute function public.tell_couple_row();

revoke execute on function public.tell_couple(uuid, text, text, text), public.tell_change(), public.tell_profile(), public.tell_couple_row()
  from public, anon, authenticated;

-- チャンネルに入れるのは、今のふたりの人だけ（Realtime の認可。realtime.messages の決まりで見る）。
-- 送る決まり（insert）は作らない：アプリからは送れない
create policy "couple members receive" on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast'
         and (select realtime.topic()) = 'couple:' || (select public.my_couple())::text);
