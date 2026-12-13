"use client";

import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

/** shadcn/ui Slider (Radix), with a colour you can set. */
export function Slider({ className, color = "var(--primary)", ...props }: React.ComponentProps<typeof SliderPrimitive.Root> & { color?: string }) {
  return (
    <SliderPrimitive.Root className={cn("relative flex w-full touch-none select-none items-center py-2", className)} {...props}>
      <SliderPrimitive.Track className="relative h-2.5 w-full grow overflow-hidden rounded-full" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)` }}>
        <SliderPrimitive.Range className="absolute h-full rounded-full" style={{ background: color }} />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        aria-label="Amount"
        className="block size-6 rounded-full border-4 bg-white shadow-lg transition-transform outline-none hover:scale-110 focus-visible:scale-110 active:scale-95"
        style={{ borderColor: color }}
      />
    </SliderPrimitive.Root>
  );
}
