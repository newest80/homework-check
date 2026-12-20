import { redirect } from "next/navigation";
import { missingEnv } from "@/lib/auth";
import { getSession } from "@/lib/session";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const missing = missingEnv();
  if (missing.length === 0 && (await getSession())) redirect("/");
  return (
    <main className="wrap">
      <div className="login card">
        <h1>오늘 과제</h1>
        {missing.length > 0 ? (
          <p className="err" role="alert">
            서버 설정이 끝나지 않았습니다. 환경변수 {missing.join(", ")} 를 입력하세요.
          </p>
        ) : (
          <LoginForm />
        )}
      </div>
    </main>
  );
}
