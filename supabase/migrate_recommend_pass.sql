-- 추천 과제 통과 기준: 전체를 100점으로 PASS_COUNT회(lib/recommend.ts) 풀어야 통과(done_at)한다.
-- supabase/migrate_recommend.sql 다음에 한 번 실행한다. (여러 번 실행해도 안전하다)

alter table study_assignments add column if not exists perfect_count int not null default 0; -- 전체를 100점으로 푼 횟수
