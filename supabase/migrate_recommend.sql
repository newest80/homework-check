-- 사자성어 추천 과제. 선생님이 추천 목록에서 골라 날짜를 정해 출제하면 한 줄이 생긴다.
-- 사자성어는 quiz_answers처럼 id 대신 한글로 저장한다(사자성어를 다시 넣어도 유지).
-- Supabase SQL 편집기에서 한 번 실행한다. (여러 번 실행해도 안전하다)

create table if not exists study_assignments (
  id bigint generated always as identity primary key,
  date date not null,
  mode text not null check (mode in ('type', 'cloze', 'meaning')),
  hanguls text[] not null check (cardinality(hanguls) between 1 and 40),
  created_at timestamptz not null default now(),
  done_at timestamptz,        -- 처음으로 끝까지 푼 시각
  correct int                 -- 그때 맞힌 개수
);

create index if not exists study_assignments_date_idx on study_assignments (date);

alter table study_assignments enable row level security;

grant all on study_assignments to service_role;
grant all on all sequences in schema public to service_role;
