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
        router.replace("/");
        router.refresh();
      }}
    >
      관리 종료
    </button>
  );
}
