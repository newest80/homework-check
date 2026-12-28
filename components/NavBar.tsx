import Link from "next/link";
import type { Role } from "@/lib/schedule";
import IdleLogout from "./IdleLogout";
import LogoutButton from "./LogoutButton";

const items = [
  { href: "/", key: "day", label: "오늘" },
  { href: "/week", key: "week", label: "주간" },
  { href: "/study", key: "study", label: "사자성어" },
  { href: "/study/assign", key: "assign", label: "추천 과제" },
  { href: "/study/log", key: "log", label: "내 기록" },
];

export default function NavBar({ role, active }: { role: Role; active: "day" | "week" | "study" | "assign" | "log" | "admin" }) {
  return (
    <nav className="nav" aria-label="메뉴">
      <div className="nav-inner">
        {items.map((i) => (
          <Link key={i.key} href={i.href} className={active === i.key ? "on" : ""} aria-current={active === i.key ? "page" : undefined}>
            {i.label}
          </Link>
        ))}
        {role !== "teacher" && <span className="sp" />}
        <Link
          href="/admin"
          className={`${active === "admin" ? "on" : ""}${role !== "teacher" ? " quiet" : ""}`}
          aria-current={active === "admin" ? "page" : undefined}
        >
          관리자
        </Link>
        {role === "teacher" && <span className="sp" />}
        {role === "teacher" && <LogoutButton />}
        {role === "teacher" && <IdleLogout />}
      </div>
    </nav>
  );
}
