import Link from "next/link";

export function Nav({ current }: { current: "today" | "tasks" }) {
  return (
    <nav className="nav">
      <Link href="/" className={current === "today" ? "active" : ""}>
        Today
      </Link>
      <Link href="/tasks" className={current === "tasks" ? "active" : ""}>
        Tasks
      </Link>
      <form action="/auth/signout" method="post" style={{ marginLeft: "auto" }}>
        <button className="link">Sign out</button>
      </form>
    </nav>
  );
}
