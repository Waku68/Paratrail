-- 相手の「行きたいところ」を「行った！」にするとき、写真といっしょに、写真の作者の表示（photo_credit）も変えられるようにする（設計書 §8.5）。
-- 前のままだと、相手が写真を差しかえても、前の写真の作者の名前が残る。変えたのは keep.photo_credit の1行だけ
create or replace function public.entries_guard() returns trigger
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
    keep.photo_credit := new.photo_credit;
  elsif old.section = 'value' and new.section = 'value' then
    keep.title := new.title;
  else
    raise exception '相手の記録は、行きたいところを「行った！」にするか、お題の名前しかなおせません' using errcode = '42501';
  end if;
  keep.updated_at := now();
  return keep;
end $$;
