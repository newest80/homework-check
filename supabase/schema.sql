-- 일별 과제 체크 사이트 스키마. Supabase SQL 편집기에서 한 번 실행한다.
-- 모든 테이블은 RLS를 켜고 정책을 두지 않는다. 서버가 서비스 키로만 접근한다.

create table if not exists default_tasks (
  id bigint generated always as identity primary key,
  title text not null,
  position int not null default 0,
  active boolean not null default true,
  opens_study boolean not null default false
);
-- 학습 화면과 연결된 과제는 한 행만
create unique index if not exists default_tasks_one_study on default_tasks (opens_study) where opens_study;

create table if not exists default_task_days (
  id bigint generated always as identity primary key,
  task_id bigint not null references default_tasks(id) on delete cascade,
  weekday int not null check (weekday between 1 and 7), -- 1=월 … 7=일
  valid_from date not null,
  valid_to date
);
create index if not exists default_task_days_task on default_task_days (task_id);

create table if not exists daily_checks (
  date date not null, -- KST
  task_id bigint not null references default_tasks(id) on delete cascade,
  done boolean not null default false,
  updated_at timestamptz not null default now(),
  made_up_on date,
  primary key (date, task_id)
);

create table if not exists task_list (
  id bigint generated always as identity primary key,
  title text not null,
  position int not null default 0,
  active boolean not null default true
);

create table if not exists extra_tasks (
  id bigint generated always as identity primary key,
  date date not null,
  list_id bigint not null references task_list(id),
  title text not null, -- 추가한 시점의 제목 복사
  position int not null default 0,
  done boolean not null default false,
  updated_at timestamptz not null default now(),
  made_up_on date,
  unique (date, list_id)
);
create index if not exists extra_tasks_date on extra_tasks (date);

create table if not exists study_sets (
  id bigint generated always as identity primary key,
  title text not null,
  position int not null default 0,
  visible boolean not null default false -- 관리자가 공개한 묶음만 학습 화면에 나타난다
);

create table if not exists idioms (
  id bigint generated always as identity primary key,
  set_id bigint not null references study_sets(id) on delete cascade,
  seq int not null, -- 교재의 사자성어 번호
  hangul text not null,
  hanja text not null,
  meaning text not null,
  key_phrases text[] not null default '{}',
  cloze_sentence text, -- 빈칸 자리는 ____ , 없어도 됨
  unique (set_id, seq)
);

-- 이어보기 시험지: pairs=[{"hangul":..,"hanja":..}, ...] (왼쪽 한자의 인쇄 순서),
-- right_order=오른쪽 한글의 인쇄 순서(pairs 인덱스 배열). null이면 왼쪽과 같은 순서
create table if not exists match_exams (
  id bigint generated always as identity primary key,
  title text not null,
  pairs jsonb not null,
  right_order jsonb,
  position int not null default 0
);

create table if not exists settings (
  id int primary key default 1 check (id = 1),
  child_pin_hash text,
  session_version int not null default 1
);
insert into settings (id) values (1) on conflict do nothing;

create table if not exists login_attempts (
  ip_hash text primary key,
  window_start timestamptz not null,
  count int not null
);

alter table default_tasks enable row level security;
alter table default_task_days enable row level security;
alter table daily_checks enable row level security;
alter table task_list enable row level security;
alter table extra_tasks enable row level security;
alter table study_sets enable row level security;
alter table idioms enable row level security;
alter table match_exams enable row level security;
alter table settings enable row level security;
alter table login_attempts enable row level security;

-- 사자성어 퀴즈 기록
create table if not exists quiz_attempts (
  id bigint generated always as identity primary key,
  taken_at timestamptz not null default now(),
  mode text not null check (mode in ('type', 'cloze', 'match', 'meaning')),
  label text not null default '', -- 예: '41~60번 1세트'
  total int not null,
  correct int not null
);

create table if not exists quiz_answers (
  id bigint generated always as identity primary key,
  attempt_id bigint not null references quiz_attempts(id) on delete cascade,
  hangul text not null,
  correct boolean not null,
  given text -- 틀렸을 때 쓴 답(타자·빈칸 쓰기만)
);

create index if not exists quiz_answers_hangul_idx on quiz_answers (hangul);
create index if not exists quiz_attempts_taken_idx on quiz_attempts (taken_at desc);

alter table quiz_attempts enable row level security;
alter table quiz_answers enable row level security;

-- 사자성어 추천 과제
create table if not exists study_assignments (
  id bigint generated always as identity primary key,
  date date not null,
  mode text not null check (mode in ('type', 'cloze', 'meaning')),
  hanguls text[] not null check (cardinality(hanguls) between 1 and 40),
  created_at timestamptz not null default now(),
  done_at timestamptz,        -- 통과한 시각(100점 PASS_COUNT회)
  correct int,                -- 첫 풀이에서 맞힌 개수
  perfect_count int not null default 0 -- 전체를 100점으로 푼 횟수
);

create index if not exists study_assignments_date_idx on study_assignments (date);

alter table study_assignments enable row level security;

-- 사자성어 공부 시간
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

-- 서버(service_role / secret 키)만 테이블에 접근한다. 브라우저용 anon·authenticated에는 권한을 주지 않는다.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
