import Link from "next/link";

const LINKS = [
  ["today", "/", "Today"],
  ["tasks", "/tasks", "Tasks"],
  ["jobs", "/jobs", "Jobs"],
  ["workouts", "/workouts", "Gym"],
  ["habits", "/habits", "Habits"],
  ["money", "/money", "Money"],
  ["goals", "/goals", "Goals"],
  ["learning", "/learning", "Learning"],
  ["settings", "/settings", "Settings"],
] as const;

export function Nav({ current }: { current: (typeof LINKS)[number][0] }) {
  return (
    <nav className="nav">
      {LINKS.map(([key, href, label]) => (
        <Link key={key} href={href} className={current === key ? "active" : ""}>
          {label}
        </Link>
      ))}
      <form action="/auth/signout" method="post" style={{ marginLeft: "auto" }}>
        <button className="link">Sign out</button>
      </form>
    </nav>
  );
}
