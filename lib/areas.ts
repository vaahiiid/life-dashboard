export const AREAS = ["work", "money", "health", "job_search", "learning", "personal"] as const;
export type Area = (typeof AREAS)[number];

export const AREA_LABELS: Record<Area, string> = {
  work: "Work",
  money: "Money",
  health: "Health",
  job_search: "Job search",
  learning: "Learning",
  personal: "Personal",
};

export function isArea(v: string): v is Area {
  return (AREAS as readonly string[]).includes(v);
}
