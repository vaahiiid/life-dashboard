"use client";

import { useActionState } from "react";
import { Loader2, Upload } from "lucide-react";
import { importStatement, type ImportResult } from "./actions";

export function StatementUpload({ accounts }: { accounts: string[] }) {
  const [state, action, pending] = useActionState<ImportResult, FormData>(importStatement, null);
  return (
    <form action={action} className="stack" style={{ gap: 10 }}>
      <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
        <input type="file" name="file" accept=".csv,text/csv" required style={{ flex: "2 1 220px" }} />
        <input name="account" list="accounts" placeholder="Account name, e.g. Lloyds current" defaultValue={accounts[0] ?? "Lloyds current"} maxLength={40} style={{ flex: "1 1 180px" }} />
        <datalist id="accounts">{accounts.map((a) => <option key={a} value={a} />)}</datalist>
        <button disabled={pending} className="inline-flex items-center gap-2">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
          {pending ? "Reading…" : "Upload"}
        </button>
      </div>
      {state && (
        <p className="meta" style={{ whiteSpace: "normal", color: state.ok ? "#16a34a" : "#dc2626", fontWeight: 600 }}>{state.message}</p>
      )}
    </form>
  );
}
