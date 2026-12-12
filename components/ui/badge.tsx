import * as React from "react";
import { cn } from "@/lib/utils";

export function Badge({ className, style, color, ...props }: React.ComponentProps<"span"> & { color?: string }) {
  return (
    <span
      data-slot="badge"
      className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold", className)}
      style={color ? { background: `color-mix(in srgb, ${color} 14%, transparent)`, color, ...style } : style}
      {...props}
    />
  );
}
