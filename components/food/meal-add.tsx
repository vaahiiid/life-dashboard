"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { AddFood } from "@/components/food/add-food";
import { MEAL_LABEL, type RecentFood } from "@/lib/food";

/** "+ Add" next to a meal: opens the food search with that meal picked. */
export function MealAdd({ meal, recents }: { meal: string; recents: RecentFood[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" data-variant="ghost" onClick={() => setOpen(true)} aria-label={`Add to ${MEAL_LABEL[meal]}`} className="flex h-8 items-center gap-1 rounded-full bg-[#12b76a]/12 px-3 text-sm font-semibold text-[#0e9f5d]">
        <Plus className="size-4" /> Add
      </button>
      <AddFood open={open} onClose={() => setOpen(false)} meal={meal} recents={recents} />
    </>
  );
}
