-- 写真の上限と、買い切りの課金（設計書 D1・§4.9。docs/purchase.md）。
--  ・1組 写真 100 枚まで無料。ふたりのどちらかが買い切り（製品 ID は www/js/server.js の PRODUCT）を1回買えば、そのふたりは 5,000 枚まで
--  ・枚数はふたりで合わせて数える。ふたりで見る写真（photos）も、自分だけの写真（secret）も、表紙も1枚ずつ
--  ・上限に届いたら、止めるのは新しい写真を置くところだけ（前の写真は見られて、書き出せる。文字だけの記録は足せる）
--  ・買ったことは買った人につく（purchases.user_id）。ふたりの上限は、今のメンバーのだれかが、返金されていない購入を持っているかで決まる。
--    なので、解除して次の相手とペアになると、買ったことは買った人についていく
--  ・1つの購入（original_transaction_id）を持てるのは1人だけ（1回買って、いくつものアカウントに復元できないように）。
--    アカウントを削除すると、その人の購入の行も消える（同じ Apple ID で作りなおしたアカウントに、復元できる）
-- 買ったことを書くのは Edge Functions だけ（verify-purchase が Apple の署名を確かめてから、appstore-notify が返金の知らせで）。
-- 写真の置き場の決まり（photos.sql）の「置く」に、上限を足す。記録の写真の列には、置き場の場所の形しか入れられないようにする
-- （列に画像の中身を詰めて、上限をすり抜けられないように）。

-- 1) 上限の数（ここ1か所。アプリと代役は photo_quota() で読む） -------------------------------

create function public.photo_limits() returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('free', 100, 'paid', 5000)
$$;

-- 2) 買ったこと ---------------------------------------------------------------------

create table public.purchases (
  original_transaction_id text primary key,  -- Apple の購入の ID（復元しても同じ）
  user_id uuid not null references auth.users on delete cascade,
  product_id text not null,
  transaction_id text not null,
  environment text not null check (environment in ('Production', 'Sandbox')),   -- TestFlight と審査は Sandbox
  purchased_at timestamptz not null,
  revoked_at timestamptz,                    -- 返金・取り消し（null なら有効）
  signed_at timestamptz not null,            -- Apple がこの中身に署名した日時（新しいものだけで書きかえる）
  recorded_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index purchases_user on public.purchases (user_id);
alter table public.purchases enable row level security;
-- だれも直接は読み書きしない（photo_quota() と、Edge Functions の service の鍵だけ）
revoke all on public.purchases from anon, authenticated;
grant all on public.purchases to service_role;

-- そのふたりが上限を外しているか（今のメンバーのだれかが、有効な購入を持っている）
create function public.couple_paid(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.purchases p join public.couple_members m on m.user_id = p.user_id
                 where m.couple_id = c and m.left_at is null and p.revoked_at is null)
$$;

-- そのふたりの写真の枚数（両方の置き場の、ふたりのフォルダの中）
create function public.photos_used(c uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from storage.objects o
  where o.bucket_id in ('photos', 'secret') and o.name like c::text || '/%'
$$;

create function public.photo_limit(c uuid) returns int
language sql stable security definer set search_path = '' as $$
  select (public.photo_limits() ->> (case when public.couple_paid(c) then 'paid' else 'free' end))::int
$$;

-- 3) アプリが読む：今のふたりの写真の枚数と上限 -----------------------------------------------
-- { used, limit, free, paid_limit, paid, buyer }。buyer は 'me'・'partner'・null（だれが買ったか。ふたりとも買っていれば 'me'）。
-- どのふたりにもいなければ used は 0、上限は無料の数
create function public.photo_quota() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c uuid := public.my_couple();
  me uuid := auth.uid();
  lim jsonb := public.photo_limits();
  mine boolean := exists (select 1 from public.purchases where user_id = me and revoked_at is null);
  theirs boolean := c is not null and exists (
    select 1 from public.purchases p join public.couple_members m on m.user_id = p.user_id
    where m.couple_id = c and m.left_at is null and m.user_id <> me and p.revoked_at is null);
begin
  if me is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'used', case when c is null then 0 else public.photos_used(c) end,
    'limit', (lim ->> (case when mine or theirs then 'paid' else 'free' end))::int,
    'free', (lim ->> 'free')::int,
    'paid_limit', (lim ->> 'paid')::int,
    'paid', mine or theirs,
    'buyer', case when mine then 'me' when theirs then 'partner' end);
end $$;

-- 4) 置き場に置くときの上限（決まりの中で使う） -------------------------------------------
-- 置こうとしているフォルダが今のふたりで、まだ上限に届いていないか。
-- ふたりが同時に最後の1枚を置くと、少しこえることがある（数えてから置くまでの間）。そのぶんは見のがす
create function public.photo_room(folder text) returns boolean
language sql stable security definer set search_path = '' as $$
  select c is not null and folder = c::text and public.photos_used(c) < public.photo_limit(c)
  from (select public.my_couple() as c) x
$$;

alter policy "photos upload own folder" on storage.objects
  with check (bucket_id in ('photos', 'secret')
              and (storage.foldername(name))[1] = (select public.my_couple())::text
              and (storage.foldername(name))[2] = (select auth.uid())::text
              and public.photo_room((storage.foldername(name))[1]));

-- 5) 記録の写真の列は、置き場の場所の形だけ（<ふたり>/<ユーザー>/<名前>.jpg、自分だけの写真は頭に secret/） ------
-- 前からある行は確かめない（not valid）。足す・なおすときから確かめる
create function public.photo_path_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p ~ '^(secret/)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9_-]{1,64}\.jpg$'
$$;
create function public.photo_paths_ok(list jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(list) <> 'array' then false   -- 配列でなければ、数える前に止める（and は順に評価されるとはかぎらない）
              else jsonb_array_length(list) <= 50
                   and not exists (select 1 from jsonb_array_elements(list) e
                                   where jsonb_typeof(e) <> 'string' or not public.photo_path_ok(e #>> '{}')) end
$$;
alter table public.entries add constraint entries_photo_path check (photo is null or public.photo_path_ok(photo)) not valid;
alter table public.entries add constraint entries_more_photos_path check (more_photos is null or public.photo_paths_ok(more_photos)) not valid;

-- 6) 買ったことを書く（Edge Functions だけ。Apple の署名を確かめたあとで） --------------------------
-- t：確かめた取引 { original_transaction_id, transaction_id, product_id, environment, purchased_at, revoked_at, signed_at }
--    （日時は Apple の形のまま、1970年からのミリ秒）。
-- who があれば（verify-purchase：アプリから）、その人の購入として書く。もうほかの人が持っていれば書かずに 'taken'。
-- who がなければ（appstore-notify：返金などの知らせ）、もう書いてある購入だけを書きかえる（なければ 'unknown'）。
-- どちらも、今より古い署名の中身では書きかえない（返金のあとで、端末に残っていた古い取引を送ってきても戻らないように）。
-- 返すもの：'active'・'revoked'・'taken'・'unknown'
create function public.apply_transaction(who uuid, t jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  otid text := t ->> 'original_transaction_id';
  ms timestamptz := to_timestamp((t ->> 'signed_at')::numeric / 1000);
  revoked timestamptz := case when t ->> 'revoked_at' is null then null else to_timestamp((t ->> 'revoked_at')::numeric / 1000) end;
  cur public.purchases;
begin
  if otid is null or otid = '' then
    raise exception 'bad_transaction';
  end if;
  select * into cur from public.purchases where original_transaction_id = otid for update;
  if cur.original_transaction_id is null then
    if who is null then
      return 'unknown';
    end if;
    begin
      insert into public.purchases (original_transaction_id, user_id, product_id, transaction_id, environment, purchased_at, revoked_at, signed_at)
      values (otid, who, t ->> 'product_id', t ->> 'transaction_id', t ->> 'environment',
              to_timestamp((t ->> 'purchased_at')::numeric / 1000), revoked, ms);
    exception when unique_violation then
      return public.apply_transaction(who, t);   -- 同時にほかの呼び出しが書いた：もう一度（今度は行がある）
    end;
    return case when revoked is null then 'active' else 'revoked' end;
  end if;
  if who is not null and cur.user_id <> who then
    return 'taken';
  end if;
  if ms >= cur.signed_at then
    update public.purchases set transaction_id = t ->> 'transaction_id', revoked_at = revoked, signed_at = ms, updated_at = now()
    where original_transaction_id = otid
    returning * into cur;
  end if;
  return case when cur.revoked_at is null then 'active' else 'revoked' end;
end $$;

-- 呼べる人を絞る（Supabase は新しい関数を anon にも呼べるようにするので、外してから与える）
revoke execute on function public.photo_limits(), public.couple_paid(uuid), public.photos_used(uuid), public.photo_limit(uuid),
  public.photo_quota(), public.photo_room(text), public.photo_path_ok(text), public.photo_paths_ok(jsonb), public.apply_transaction(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.photo_quota(), public.photo_room(text) to authenticated;
-- 記録の列の確かめ（check）は、書いた人の権限で動くので、ログインした人も使える必要がある
grant execute on function public.photo_path_ok(text), public.photo_paths_ok(jsonb) to authenticated;
grant execute on function public.apply_transaction(uuid, jsonb), public.photo_quota(), public.couple_paid(uuid), public.photos_used(uuid),
  public.photo_limit(uuid), public.photo_limits() to service_role;
