"use client";

import { Drawer as D } from "vaul";
import { cn } from "@/lib/utils";

/** shadcn/ui Drawer (Vaul): a sheet that slides up from the bottom and can be swiped down. */
export const Drawer = D.Root;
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
        <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-muted-foreground/30" />
        <div className="overflow-y-auto px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3">{children}</div>
      </D.Content>
    </D.Portal>
  );
}
