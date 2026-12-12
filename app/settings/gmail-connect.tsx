"use client";

import { useState, useTransition } from "react";
import { Check, Copy, Loader2, Mail } from "lucide-react";
import { makeGmailScript } from "../inbox/actions";

export function GmailConnect({ connected }: { connected: boolean }) {
  const [script, setScript] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  function make() {
    if (connected && !confirm("This makes a new key. The script you installed before stops working until you paste the new one. Continue?")) return;
    start(async () => {
      const r = await makeGmailScript();
      if ("error" in r) setError(r.error);
      else {
        setScript(r.script);
        setError("");
      }
    });
  }

  async function copy() {
    await navigator.clipboard.writeText(script);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="stack" style={{ gap: 10 }}>
      {!script && (
        <button type="button" onClick={make} disabled={pending} style={{ justifySelf: "start" }}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />}
          {connected ? "Make a new script" : "Step 1: Make my script"}
        </button>
      )}
      {error && <p className="meta" style={{ color: "#dc2626" }}>{error}</p>}
      {script && (
        <>
          <p className="meta" style={{ whiteSpace: "normal", color: "#b54708", fontWeight: 600 }}>
            This script holds your private key. It is shown only now. Do not share it.
          </p>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" onClick={copy}>
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? "Copied" : "Copy the script"}
            </button>
          </div>
          <textarea readOnly value={script} rows={8} style={{ fontFamily: "ui-monospace, monospace", fontSize: 12, width: "100%" }} onFocus={(e) => e.currentTarget.select()} />
          <ol style={{ paddingLeft: 20, lineHeight: 1.7, fontSize: ".92rem" }}>
            <li>Press <strong>Copy the script</strong> above.</li>
            <li>
              Open <a href="https://script.google.com/home/projects/create" target="_blank" rel="noreferrer">script.google.com (new project)</a>. Use the same Google account as your Gmail.
            </li>
            <li>Click inside the code box, select everything (Ctrl+A, or ⌘+A on Mac), and paste (Ctrl+V or ⌘+V).</li>
            <li>Click <strong>Untitled project</strong> at the top and name it <strong>Life Dashboard</strong>. Press the 💾 save icon.</li>
            <li>In the box at the top next to <strong>Debug</strong>, choose <strong>setup</strong>. Press <strong>▶ Run</strong>.</li>
            <li>
              Google asks for permission: <strong>Review permissions</strong> → choose your Gmail → <strong>Advanced</strong> → <strong>Go to Life Dashboard (unsafe)</strong> → <strong>Allow</strong>.
              It says &quot;unsafe&quot; only because it is your own script, not an app from the store.
            </li>
            <li>That is all. Within 5 minutes, emails from the last 2 days appear in <a href="/inbox">Inbox</a> and invites in your calendar.</li>
          </ol>
        </>
      )}
    </div>
  );
}
