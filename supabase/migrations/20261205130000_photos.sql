-- 写真の置き場（Phase 2 の 4。設計書 §4.6）。
-- どちらも `<ふたりの ID>/<ユーザーの ID>/<ランダム>.jpg`。
--  ・photos：ふたりで見る写真。読めるのは今のふたりの人。置く・消すのは自分のフォルダだけ
--  ・secret：自分だけの写真。読むのも置く・消すのも本人だけ（今のふたりの中の自分のフォルダ）
-- JPEG だけ・10MB まで（アプリは長い辺 1600px の JPEG にしてから送る）。上書き・移動はできない（決まりを作らない）。
-- 解除・退会で消すのは 7 の関数（Storage API で。SQL で消すとファイルが残る。§2.3 の 12）。

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('photos', 'photos', false, 10485760, array['image/jpeg']),
  ('secret', 'secret', false, 10485760, array['image/jpeg']);

-- photos：今のふたりのフォルダなら読める
create policy "photos read own couple" on storage.objects for select to authenticated
  using (bucket_id = 'photos'
         and (storage.foldername(name))[1] = (select public.my_couple())::text);
-- photos・secret：置く・消すのは、今のふたりの中の自分のフォルダだけ
create policy "photos upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('photos', 'secret')
              and (storage.foldername(name))[1] = (select public.my_couple())::text
              and (storage.foldername(name))[2] = (select auth.uid())::text);
create policy "photos delete own folder" on storage.objects for delete to authenticated
  using (bucket_id in ('photos', 'secret')
         and (storage.foldername(name))[1] = (select public.my_couple())::text
         and (storage.foldername(name))[2] = (select auth.uid())::text);
-- secret：読むのも本人だけ
create policy "secret read own folder" on storage.objects for select to authenticated
  using (bucket_id = 'secret'
         and (storage.foldername(name))[1] = (select public.my_couple())::text
         and (storage.foldername(name))[2] = (select auth.uid())::text);
