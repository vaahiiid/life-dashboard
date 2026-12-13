import { redirect } from "next/navigation";

// Tasks now open in a sheet on the Tasks page.
export default async function EditTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/tasks?open=${encodeURIComponent(id)}`);
}
