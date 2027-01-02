-- 사자성어 공부 시간. 학습 화면을 한 번 여는 동안(방식마다) 한 줄이 생기고, 공부하는 동안 seconds가 늘어난다.
-- Supabase SQL 편집기에서 한 번 실행한다. (여러 번 실행해도 안전하다)

create table if not exists study_time (
  key uuid primary key, -- 브라우저가 만든 번호. 같은 구간을 다시 보내도 두 번 더해지지 않는다
  date date not null, -- KST
  mode text not null check (mode in ('list', 'card', 'type', 'cloze', 'match', 'meaning')),
  seconds int not null check (seconds between 1 and 86400),
  updated_at timestamptz not null default now()
);
create index if not exists study_time_date_idx on study_time (date desc);
alter table study_time enable row level security;

-- 날짜·방식별 합계
create or replace view study_time_daily with (security_invoker = true) as
  select date, mode, sum(seconds)::int as seconds from study_time group by date, mode;

revoke all on study_time, study_time_daily from anon, authenticated;
grant all on study_time, study_time_daily to service_role;
