"use client";

import { Drawer as D } from "vaul";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * shadcn/ui Drawer (Vaul): a sheet that slides up from the bottom.
 * It only closes by dragging the grey handle, tapping outside, or the ✕, so pinching
 * or scrolling inside the sheet (e.g. zooming out on a phone) never closes it by mistake.
 */
export function Drawer(props: React.ComponentProps<typeof D.Root>) {
  return <D.Root handleOnly {...props} />;
}
export const DrawerTitle = D.Title;
export const DrawerDescription = D.Description;

export function DrawerContent({ className, children, ...props }: React.ComponentProps<typeof D.Content>) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
      <D.Content
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-3xl border bg-card outline-none",
          className,
        )}
        {...props}
      >
        <div className="relative flex h-10 shrink-0 items-center justify-center">
          <D.Handle className="!h-1.5 !w-12 !rounded-full !bg-muted-foreground/30" />
          <D.Close aria-label="Close" data-variant="ghost" className="absolute right-3 top-2 flex size-8 items-center justify-center rounded-full bg-muted/80 text-muted-foreground hover:bg-muted">
            <X className="size-4" />
          </D.Close>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-1">{children}</div>
      </D.Content>
    </D.Portal>
  );
}
