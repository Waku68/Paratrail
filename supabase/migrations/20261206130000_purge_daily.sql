-- 毎日の片づけ（Phase 2 の 15。設計書 §4.5）：データベースの時計（pg_cron）が、毎日 3 時（日本時間）に Edge Function の purge を呼ぶ。
-- Supabase のすすめる形（pg_cron ＋ pg_net ＋ Vault）。URL と鍵はここに書かず、Vault の2つ（名前は下）から、呼ぶたびに読む：
--   project_url … https://<project-ref>.supabase.co
--   purge_key   … 新しい形の secret key（sb_secret_…）。purge は apikey の欄でくらべる
-- Vault に入れるのはユーザー（docs/supabase-setup.md の 7）。入っていなければ、呼ぶところで止まって、何も消さない。
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- API には出さない置き場（PostgREST が出すのは public と graphql_public だけ。config.jsonc の api.schemas）
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- purge を1回呼ぶ（時計が毎日呼ぶ。たしかめるときは SQL Editor で select private.purge_now(); → 答えは net._http_response）。
-- 返すのは送った頼みの番号。届いたかどうかは、あとで net._http_response の同じ番号の行を見る
create or replace function private.purge_now() returns bigint
language plpgsql set search_path = '' as $$
declare
  url text := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url');
  key text := (select decrypted_secret from vault.decrypted_secrets where name = 'purge_key');
begin
  if url is null or key is null then
    raise exception 'purge_not_configured'
      using hint = 'Vault に project_url と purge_key を入れる（docs/supabase-setup.md の 7）';
  end if;
  return net.http_post(
    url := rtrim(url, '/') || '/functions/v1/purge',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', key),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000   -- 写真が多い日は時間がかかる（途中で切れても、次の日に続きをする）
  );
end $$;
revoke execute on function private.purge_now() from public, anon, authenticated;

-- 毎日 18:00 UTC（日本時間の 3:00）。同じ名前で呼べば、上書きになる
select cron.schedule('paratrail-purge', '0 18 * * *', 'select private.purge_now()');
