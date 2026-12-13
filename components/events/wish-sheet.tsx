"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Copy, MessageCircle, MessageSquare, Share2 } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { patchPerson } from "@/app/events/actions";
import { defaultMessage } from "@/lib/events";
import { Avatar, type PersonUp } from "./board";

/** Write a wish and send it with the user's own WhatsApp or Messages app. Nothing is sent by the dashboard itself. */
export function WishSheet({ u, onClose, onWished }: { u: PersonUp; onClose: () => void; onWished: (years: number[]) => void }) {
  const [text, setText] = useState(u.message || defaultMessage(u, u.years));
  const [, start] = useTransition();
  const year = Number(u.date.slice(0, 4));
  const [wished, setWished] = useState(u.wished_years.includes(year));
  const phone = (u.phone ?? "").replace(/[^\d+]/g, "");
  const waPhone = phone.replace(/^\+/, "").replace(/^0/, "44");
  const body = encodeURIComponent(text);

  function mark(v: boolean) {
    const ys = v ? [...u.wished_years, year] : u.wished_years.filter((y) => y !== year);
    setWished(v);
    onWished(ys);
    start(async () => { if (!(await patchPerson(u.id, { wished_years: ys }))) toast.error("Couldn't save. Try again."); });
  }
  const sent = () => { if (!wished) mark(true); };

  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        <div className="flex items-center gap-3">
          <Avatar p={u} size={48} />
          <div className="min-w-0">
            <DrawerTitle className="m-0 truncate text-xl font-bold !text-foreground">Wish {u.title.replace(/['’]s\b.*$/i, "")}</DrawerTitle>
            <DrawerDescription className="text-sm text-muted-foreground">Edit the message, then send it from your own app.</DrawerDescription>
          </div>
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} className="mt-4 w-full text-base" />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <a href={phone ? `https://wa.me/${waPhone}?text=${body}` : `https://wa.me/?text=${body}`} target="_blank" rel="noreferrer" onClick={sent} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#25d366] font-semibold text-white"><MessageCircle className="size-5" /> WhatsApp</a>
          <a href={`sms:${phone}${/iPhone|iPad|Mac/.test(typeof navigator !== "undefined" ? navigator.userAgent : "") ? "&" : "?"}body=${body}`} onClick={sent} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#0ba5ec] font-semibold text-white"><MessageSquare className="size-5" /> Text</a>
          <button type="button" data-variant="ghost" onClick={async () => { await navigator.clipboard.writeText(text); toast.success("Copied"); }} className="flex h-11 items-center justify-center gap-2 rounded-xl border font-medium"><Copy className="size-4" /> Copy</button>
          <button type="button" data-variant="ghost" onClick={async () => { if (navigator.share) { try { await navigator.share({ text }); sent(); } catch {} } else { await navigator.clipboard.writeText(text); toast.success("Copied"); } }} className="flex h-11 items-center justify-center gap-2 rounded-xl border font-medium"><Share2 className="size-4" /> Share</button>
        </div>
        {!phone && <p className="mt-2 text-xs text-muted-foreground">Add their phone number (Edit) to open their chat straight away.</p>}
        <button type="button" data-variant="ghost" onClick={() => mark(!wished)} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl border text-sm font-semibold" style={wished ? { background: "#12b76a", borderColor: "#12b76a", color: "#fff" } : undefined}>
          <Check className="size-4" /> {wished ? `Wished for ${year}` : "Mark as wished"}
        </button>
      </DrawerContent>
    </Drawer>
  );
}
