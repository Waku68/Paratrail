-- 相手の「行きたいところ」を「行った！」にするとき、場所がまだ決まっていなければ、場所も入れられるようにする（docs/phase3.md の 8）。
-- 画面では前から場所をえらべたのに、ここで捨てていた。もう決まっている場所は、今までどおり変えられない。
-- 変えたのは「if old.lat is null …」のところだけ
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
    if old.lat is null and old.place_id is null then
      keep.lat := new.lat;
      keep.lng := new.lng;
      keep.place_id := new.place_id;
    end if;
  elsif old.section = 'value' and new.section = 'value' then
    keep.title := new.title;
  else
    raise exception '相手の記録は、行きたいところを「行った！」にするか、お題の名前しかなおせません' using errcode = '42501';
  end if;
  keep.updated_at := now();
  return keep;
end $$;
