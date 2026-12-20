-- 사자성어 퀴즈 기록 (타자 퀴즈·빈칸 쓰기·이어보기·뜻 고르기).
-- 풀이가 끝날 때마다 한 줄(quiz_attempts)과 문제별 결과(quiz_answers)가 쌓인다.
-- 사자성어는 id 대신 한글로 기록해서, 사자성어 데이터를 다시 넣어도 기록이 유지된다.
-- Supabase SQL 편집기에서 한 번 실행한다. (여러 번 실행해도 안전하다)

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

grant all on quiz_attempts, quiz_answers to service_role;
grant all on all sequences in schema public to service_role;