"use client";

import { useRouter } from "next/navigation";
import { logoutAction } from "@/app/actions";

export default function LogoutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await logoutAction();
        router.replace("/login");
        router.refresh();
      }}
    >
      로그아웃
    </button>
  );
}
