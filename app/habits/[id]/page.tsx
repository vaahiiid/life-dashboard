import { redirect } from "next/navigation";

export default async function HabitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/habits?open=${encodeURIComponent(id)}`);
}
