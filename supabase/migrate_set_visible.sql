-- 사자성어 묶음 공개 여부. 관리자 화면에서 체크한 묶음만 학습 화면에 나타난다.
-- Supabase SQL 편집기에서 한 번 실행한다. (여러 번 실행해도 안전하다)
-- 처음 추가할 때만 41~60번을 공개로 두고, 나머지와 새 묶음은 비공개다.

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'study_sets' and column_name = 'visible'
  ) then
    alter table study_sets add column visible boolean not null default false;
    update study_sets set visible = true where title = '41~60번';
  end if;
end $$;
