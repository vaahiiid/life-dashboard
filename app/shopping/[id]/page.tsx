import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TripView, type TripItem } from "@/components/shopping/trip";
import { Nav } from "../../nav";

export const dynamic = "force-dynamic";

export default async function TripPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ scanned?: string; ticked?: string; saved?: string }> }) {
  const { id } = await params;
  const { scanned, ticked, saved } = await searchParams;
  const supabase = await createClient();
  const [{ data: t }, { data: items }] = await Promise.all([
    supabase.from("shopping_trips").select("id,shop,day,receipt_total,notes").eq("id", id).maybeSingle(),
    supabase.from("shopping_items").select("id,name,category,qty,price,discount,discount_label,kind").eq("trip_id", id).order("created_at"),
  ]);
  if (!t) notFound();
  return (
    <>
      <Nav current="shopping" />
      <TripView
        trip={{ id: t.id, shop: t.shop, day: t.day, receipt_total: t.receipt_total == null ? null : Number(t.receipt_total), notes: t.notes }}
        items={((items ?? []) as TripItem[]).map((i) => ({ ...i, qty: Number(i.qty), price: Number(i.price), discount: Number(i.discount ?? 0), discount_label: i.discount_label ?? null, kind: i.kind ?? "item" }))}
        scanned={scanned ? Number(scanned) || 0 : null}
        ticked={ticked ? Number(ticked) || 0 : 0}
        saved={saved ? Number(saved) || 0 : 0}
      />
    </>
  );
}
