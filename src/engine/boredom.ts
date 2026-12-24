/**
 * Boredom Checker engine (Phase 10, Step 10.3).
 *
 * Pure filtering/selection over a curated activity list — no AI, no API
 * calls. Suggestions are filtered by today's Daily Log energy and pain
 * levels so a flare day never suggests a high-energy activity.
 */

export type ActivityEnergy = "low" | "medium" | "high";
export type ActivityPain = "any" | "avoid-severe" | "avoid-all";

export interface BoredomActivity {
  id: string;
  text: string;
  category: string;
  energy: ActivityEnergy;
  pain: ActivityPain;
  custom?: boolean;
}

export const DEFAULT_ACTIVITIES: BoredomActivity[] = [
  // Rest / low energy
  { id: "make-warm-drink", text: "Make a warm drink and sit somewhere comfortable for five minutes.", category: "Rest", energy: "low", pain: "any" },
  { id: "favorite-song", text: "Put on one favorite song and listen to the whole thing.", category: "Music", energy: "low", pain: "any" },
  { id: "window-stretch", text: "Stand or sit by a window and do a couple of gentle stretches.", category: "Rest", energy: "low", pain: "any" },
  { id: "happy-photos", text: "Look through photos from a happy day.", category: "Rest", energy: "low", pain: "any" },
  { id: "three-lines", text: "Write three lines in your journal — no topic required.", category: "Creative", energy: "low", pain: "avoid-severe" },
  { id: "water-plants", text: "Water a plant, or check on the ones you have.", category: "Home", energy: "low", pain: "avoid-severe" },
  { id: "one-drawer", text: "Sort through one small drawer or shelf, seated if you like.", category: "Home", energy: "low", pain: "avoid-severe" },
  { id: "fold-laundry", text: "Fold a small pile of laundry while seated.", category: "Home", energy: "low", pain: "avoid-severe" },
  // Medium energy
  { id: "short-walk", text: "Take a short walk around the block at an easy pace.", category: "Movement", energy: "medium", pain: "avoid-severe" },
  { id: "desk-tidy", text: "Tidy just your desk surface — five minutes max.", category: "Home", energy: "medium", pain: "avoid-severe" },
  { id: "simple-snack", text: "Make a simple snack from scratch.", category: "Home", energy: "medium", pain: "avoid-severe" },
  { id: "message-friend", text: "Message a friend you have not heard from in a while.", category: "Social", energy: "medium", pain: "any" },
  { id: "tidy-sprint", text: "Put on music and do a five-minute tidy sprint.", category: "Movement", energy: "medium", pain: "avoid-severe" },
  { id: "breathing", text: "Try a short breathing or grounding exercise.", category: "Rest", energy: "medium", pain: "any" },
  // High energy
  { id: "dance-three-songs", text: "Dance to three songs in a row.", category: "Movement", energy: "high", pain: "any" },
  { id: "game-round", text: "Play a round of your favorite game.", category: "Play", energy: "high", pain: "avoid-all" },
  { id: "comedy-clips", text: "Watch a comedy clip compilation.", category: "Play", energy: "high", pain: "any" },
  { id: "five-words", text: "Learn five new words in another language.", category: "Learn", energy: "high", pain: "avoid-all" },
  { id: "rearrange-corner", text: "Rearrange a corner of your room.", category: "Home", energy: "high", pain: "avoid-all" },
  { id: "saved-episode", text: "Start that episode you saved for a good-energy day.", category: "Play", energy: "high", pain: "avoid-all" },
];

/** Normalize activity text for duplicate detection (case/space/punctuation-insensitive). */
export function normalizeActivityText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when an activity with the same normalized text already exists. */
export function isDuplicateActivity(
  text: string,
  activities: BoredomActivity[],
): boolean {
  const needle = normalizeActivityText(text);
  if (!needle) return false;
  return activities.some((a) => normalizeActivityText(a.text) === needle);
}

/** Daily Log energy string -> rank 1 (lowest) .. 4 (highest). Unknown/null -> 2. */
export function energyRank(energyLevel: string | null | undefined): number {
  switch (energyLevel) {
    case "Low Energy All Day":
      return 1;
    case "Normal to Low Energy":
      return 2;
    case "High Energy":
      return 4;
    case "Normal Level of Energy":
    default:
      return 3;
  }
}

/** Daily Log pain string -> rank 1 (none) .. 5 (severe). Unknown/null -> 1. */
export function painRank(painLevel: string | null | undefined): number {
  switch (painLevel) {
    case "Barely Any Pain":
      return 2;
    case "Noticeable Pain":
      return 3;
    case "Limiting Pain":
      return 4;
    case "Severe Pain":
      return 5;
    case "No Pain":
    default:
      return 1;
  }
}

function energyAllows(activity: BoredomActivity, rank: number): boolean {
  if (activity.energy === "low") return true;
  if (activity.energy === "medium") return rank >= 2;
  return rank >= 3; // high needs Normal or High energy days
}

function painAllows(activity: BoredomActivity, rank: number): boolean {
  if (activity.pain === "any") return true;
  if (activity.pain === "avoid-severe") return rank <= 3;
  return rank <= 2; // avoid-all: No Pain / Barely Any Pain only
}

/** Activities suitable for the given energy/pain levels. */
export function filterActivities(
  activities: BoredomActivity[],
  energyLevel: string | null | undefined,
  painLevel: string | null | undefined,
): BoredomActivity[] {
  const eRank = energyRank(energyLevel);
  const pRank = painRank(painLevel);
  return activities.filter((a) => energyAllows(a, eRank) && painAllows(a, pRank));
}

/**
 * Pick a random suitable activity, avoiding an immediate repeat of
 * `excludeId` when alternatives exist. Returns null when nothing fits.
 * `rng` is injectable for deterministic tests.
 */
export function suggestActivity(
  activities: BoredomActivity[],
  energyLevel: string | null | undefined,
  painLevel: string | null | undefined,
  excludeId?: string | null,
  rng: () => number = Math.random,
): BoredomActivity | null {
  const pool = filterActivities(activities, energyLevel, painLevel);
  if (pool.length === 0) return null;
  const withoutExcluded =
    excludeId && pool.length > 1 ? pool.filter((a) => a.id !== excludeId) : pool;
  const index = Math.floor(rng() * withoutExcluded.length);
  return withoutExcluded[Math.min(index, withoutExcluded.length - 1)] ?? null;
}
