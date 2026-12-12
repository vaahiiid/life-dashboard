"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { BANK_CATEGORIES, guessCategory, hashRows, parseStatement } from "@/lib/bank";
import { str } from "@/lib/form";

function refresh() {
  revalidatePath("/bank");
  revalidatePath("/money");
}

export type ImportResult = { ok: boolean; message: string } | null;

/** Reads a statement CSV and adds lines that are not already saved. */
export async function importStatement(_prev: ImportResult, fd: FormData): Promise<ImportResult> {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose your CSV file first." };
  if (file.size > 4_000_000) return { ok: false, message: "That file is too big. Download a shorter date range (up to 1 year)." };
  const account = str(fd, "account").slice(0, 40) || "Main";
  const { rows, error } = parseStatement(await file.text());
  if (error) return { ok: false, message: error };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return { ok: false, message: "Please sign in again." };

  const { data: ruleRows } = await supabase.from("bank_rules").select("merchant,category");
  const rules = new Map((ruleRows ?? []).map((r) => [r.merchant.toLowerCase(), r.category]));
  const hashes = hashRows(account, rows);
  const records = rows.map((r, i) => ({
    user_id: userId,
    account,
    ...r,
    category: guessCategory(r.description, r.merchant, r.amount, r.tx_type, rules),
    hash: hashes[i],
  }));

  let added = 0;
  for (let i = 0; i < records.length; i += 500) {
    const { data, error: dbError } = await supabase
      .from("bank_transactions")
      .upsert(records.slice(i, i + 500), { onConflict: "user_id,hash", ignoreDuplicates: true })
      .select("id");
    if (dbError) return { ok: false, message: `Could not save: ${dbError.message}` };
    added += data?.length ?? 0;
  }
  refresh();
  const days = rows.map((r) => r.day).sort();
  const skipped = rows.length - added;
  return {
    ok: true,
    message: `Added ${added} new transaction${added === 1 ? "" : "s"} (${days[0]} to ${days[days.length - 1]})${skipped ? `, skipped ${skipped} already saved` : ""}.`,
  };
}

/** Changes one line's category; with "remember", every line from that shop now and later. */
export async function setCategory(fd: FormData) {
  const id = str(fd, "id");
  const category = str(fd, "category");
  if (!id || !(BANK_CATEGORIES as readonly string[]).includes(category)) return;
  const supabase = await createClient();
  if (str(fd, "remember") === "on") {
    const { data: tx } = await supabase.from("bank_transactions").select("merchant").eq("id", id).maybeSingle();
    if (tx) {
      await supabase.from("bank_rules").upsert({ merchant: tx.merchant, category }, { onConflict: "user_id,merchant" });
      await supabase.from("bank_transactions").update({ category }).eq("merchant", tx.merchant);
    }
  } else {
    await supabase.from("bank_transactions").update({ category }).eq("id", id);
  }
  refresh();
}

export async function deleteRule(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("bank_rules").delete().eq("id", id);
  refresh();
}

/** Removes every bank line and rule for this user. */
export async function deleteAllBank(fd: FormData) {
  if (str(fd, "confirm") !== "DELETE") return;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return;
  await supabase.from("bank_transactions").delete().eq("user_id", userId);
  await supabase.from("bank_rules").delete().eq("user_id", userId);
  refresh();
}
