export type PrimePlatformProfile = "tiktok" | "instagram" | "youtube" | "multi";

export interface PrimeSlotDefinition {
  id: string;
  label: string;
  hour: number;
  minute: number;
  isPrime: boolean;
}

export interface ResolvedPrimeSlot extends PrimeSlotDefinition {
  dayOffset: number;
  date: Date;
  datetimeLocal: string;
  timeText: string;
  isPast: boolean;
  scheduledCount: number;
}

const WEEKDAY_SLOTS: Record<PrimePlatformProfile, PrimeSlotDefinition[]> = {
  tiktok: [
    { id: "s1", label: "Pagi 1", hour: 6, minute: 45, isPrime: false },
    { id: "s2", label: "Pagi 2", hour: 9, minute: 15, isPrime: false },
    { id: "s3", label: "Siang 1", hour: 11, minute: 45, isPrime: true },
    { id: "s4", label: "Siang 2", hour: 13, minute: 30, isPrime: false },
    { id: "s5", label: "Sore 1", hour: 15, minute: 15, isPrime: false },
    { id: "s6", label: "Prime 1", hour: 17, minute: 0, isPrime: true },
    { id: "s7", label: "Prime 2", hour: 18, minute: 30, isPrime: true },
    { id: "s8", label: "Prime 3", hour: 19, minute: 45, isPrime: true },
    { id: "s9", label: "Prime 4", hour: 21, minute: 15, isPrime: true },
    { id: "s10", label: "Malam", hour: 22, minute: 45, isPrime: false },
  ],
  instagram: [
    { id: "s1", label: "Pagi 1", hour: 7, minute: 30, isPrime: false },
    { id: "s2", label: "Pagi 2", hour: 9, minute: 45, isPrime: false },
    { id: "s3", label: "Siang 1", hour: 11, minute: 45, isPrime: true },
    { id: "s4", label: "Siang 2", hour: 13, minute: 30, isPrime: false },
    { id: "s5", label: "Sore 1", hour: 15, minute: 30, isPrime: false },
    { id: "s6", label: "Prime 1", hour: 17, minute: 15, isPrime: true },
    { id: "s7", label: "Prime 2", hour: 18, minute: 30, isPrime: true },
    { id: "s8", label: "Prime 3", hour: 19, minute: 45, isPrime: true },
    { id: "s9", label: "Prime 4", hour: 21, minute: 0, isPrime: true },
    { id: "s10", label: "Malam", hour: 22, minute: 15, isPrime: false },
  ],
  youtube: [
    { id: "s1", label: "Pagi 1", hour: 7, minute: 30, isPrime: false },
    { id: "s2", label: "Pagi 2", hour: 10, minute: 0, isPrime: false },
    { id: "s3", label: "Siang 1", hour: 12, minute: 0, isPrime: false },
    { id: "s4", label: "Siang 2", hour: 13, minute: 45, isPrime: false },
    { id: "s5", label: "Sore 1", hour: 15, minute: 15, isPrime: true },
    { id: "s6", label: "Prime 1", hour: 16, minute: 45, isPrime: true },
    { id: "s7", label: "Prime 2", hour: 18, minute: 15, isPrime: true },
    { id: "s8", label: "Prime 3", hour: 19, minute: 45, isPrime: true },
    { id: "s9", label: "Prime 4", hour: 21, minute: 0, isPrime: true },
    { id: "s10", label: "Malam", hour: 22, minute: 30, isPrime: false },
  ],
  multi: [
    { id: "s1", label: "Pagi 1", hour: 7, minute: 0, isPrime: false },
    { id: "s2", label: "Pagi 2", hour: 9, minute: 30, isPrime: false },
    { id: "s3", label: "Siang 1", hour: 11, minute: 45, isPrime: true },
    { id: "s4", label: "Siang 2", hour: 13, minute: 30, isPrime: false },
    { id: "s5", label: "Sore 1", hour: 15, minute: 15, isPrime: false },
    { id: "s6", label: "Prime 1", hour: 17, minute: 0, isPrime: true },
    { id: "s7", label: "Prime 2", hour: 18, minute: 30, isPrime: true },
    { id: "s8", label: "Prime 3", hour: 19, minute: 45, isPrime: true },
    { id: "s9", label: "Prime 4", hour: 21, minute: 15, isPrime: true },
    { id: "s10", label: "Malam", hour: 22, minute: 45, isPrime: false },
  ],
};

const WEEKEND_SLOTS: Record<PrimePlatformProfile, PrimeSlotDefinition[]> = {
  tiktok: [
    { id: "s1", label: "Pagi 1", hour: 8, minute: 30, isPrime: false },
    { id: "s2", label: "Pagi 2", hour: 10, minute: 15, isPrime: false },
    { id: "s3", label: "Siang 1", hour: 12, minute: 0, isPrime: true },
    { id: "s4", label: "Siang 2", hour: 13, minute: 45, isPrime: false },
    { id: "s5", label: "Prime 1", hour: 15, minute: 30, isPrime: true },
    { id: "s6", label: "Prime 2", hour: 17, minute: 0, isPrime: true },
    { id: "s7", label: "Prime 3", hour: 18, minute: 30, isPrime: true },
    { id: "s8", label: "Prime 4", hour: 20, minute: 0, isPrime: true },
    { id: "s9", label: "Malam 1", hour: 21, minute: 30, isPrime: true },
    { id: "s10", label: "Malam 2", hour: 23, minute: 0, isPrime: false },
  ],
  instagram: [
    { id: "s1", label: "Pagi 1", hour: 9, minute: 0, isPrime: false },
    { id: "s2", label: "Pagi 2", hour: 10, minute: 30, isPrime: false },
    { id: "s3", label: "Siang 1", hour: 12, minute: 0, isPrime: true },
    { id: "s4", label: "Siang 2", hour: 13, minute: 45, isPrime: false },
    { id: "s5", label: "Prime 1", hour: 15, minute: 30, isPrime: true },
    { id: "s6", label: "Prime 2", hour: 17, minute: 0, isPrime: true },
    { id: "s7", label: "Prime 3", hour: 18, minute: 30, isPrime: true },
    { id: "s8", label: "Prime 4", hour: 19, minute: 45, isPrime: true },
    { id: "s9", label: "Malam 1", hour: 21, minute: 15, isPrime: true },
    { id: "s10", label: "Malam 2", hour: 22, minute: 30, isPrime: false },
  ],
  youtube: [
    { id: "s1", label: "Pagi 1", hour: 8, minute: 45, isPrime: false },
    { id: "s2", label: "Pagi 2", hour: 10, minute: 30, isPrime: false },
    { id: "s3", label: "Siang 1", hour: 12, minute: 15, isPrime: true },
    { id: "s4", label: "Siang 2", hour: 14, minute: 0, isPrime: false },
    { id: "s5", label: "Prime 1", hour: 15, minute: 45, isPrime: true },
    { id: "s6", label: "Prime 2", hour: 17, minute: 15, isPrime: true },
    { id: "s7", label: "Prime 3", hour: 18, minute: 45, isPrime: true },
    { id: "s8", label: "Prime 4", hour: 20, minute: 0, isPrime: true },
    { id: "s9", label: "Malam 1", hour: 21, minute: 30, isPrime: true },
    { id: "s10", label: "Malam 2", hour: 22, minute: 45, isPrime: false },
  ],
  multi: [
    { id: "s1", label: "Pagi 1", hour: 8, minute: 30, isPrime: false },
    { id: "s2", label: "Pagi 2", hour: 10, minute: 15, isPrime: false },
    { id: "s3", label: "Siang 1", hour: 12, minute: 0, isPrime: true },
    { id: "s4", label: "Siang 2", hour: 13, minute: 45, isPrime: false },
    { id: "s5", label: "Prime 1", hour: 15, minute: 30, isPrime: true },
    { id: "s6", label: "Prime 2", hour: 17, minute: 0, isPrime: true },
    { id: "s7", label: "Prime 3", hour: 18, minute: 30, isPrime: true },
    { id: "s8", label: "Prime 4", hour: 20, minute: 0, isPrime: true },
    { id: "s9", label: "Malam 1", hour: 21, minute: 30, isPrime: true },
    { id: "s10", label: "Malam 2", hour: 23, minute: 0, isPrime: false },
  ],
};

const MIN_LEAD_MS = 10 * 60 * 1000;
const SLOT_COLLISION_WINDOW_MS = 30 * 60 * 1000;

export function resolvePlatformProfile(platforms: string[]): PrimePlatformProfile {
  const normalized = platforms
    .map((p) => p.toLowerCase())
    .filter((p): p is "tiktok" | "instagram" | "youtube" =>
      p === "tiktok" || p === "instagram" || p === "youtube"
    );
  if (normalized.length === 1) {
    return normalized[0];
  }
  return "multi";
}

export function getPlatformProfileLabel(profile: PrimePlatformProfile): string {
  switch (profile) {
    case "tiktok":
      return "TikTok";
    case "instagram":
      return "IG Reels";
    case "youtube":
      return "YouTube Shorts";
    default:
      return "Gabungan 3 Platform";
  }
}

export function isWeekendDay(date: Date): boolean {
  const day = date.getDay();
  return day === 0 || day === 6;
}

export function toLocalDateTimeInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

export function formatTimeHHMM(hour: number, minute: number): string {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function getTargetDate(dayOffset: number, now: Date = new Date()): Date {
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, 0, 0, 0, 0);
  return target;
}

export function buildPrimeSlotsForDay(
  dayOffset: number,
  platforms: string[],
  scheduledIsoList: string[],
  now: Date = new Date()
): ResolvedPrimeSlot[] {
  const profile = resolvePlatformProfile(platforms);
  const baseDate = getTargetDate(dayOffset, now);
  const defs = isWeekendDay(baseDate) ? WEEKEND_SLOTS[profile] : WEEKDAY_SLOTS[profile];

  const scheduledTimestamps = scheduledIsoList
    .map((iso) => Date.parse(iso))
    .filter((ts) => !Number.isNaN(ts));

  const cutoffMs = now.getTime() + MIN_LEAD_MS;

  return defs.map((def) => {
    const slotDate = new Date(
      baseDate.getFullYear(),
      baseDate.getMonth(),
      baseDate.getDate(),
      def.hour,
      def.minute,
      0,
      0
    );
    const slotMs = slotDate.getTime();
    const scheduledCount = scheduledTimestamps.filter(
      (ts) => Math.abs(ts - slotMs) <= SLOT_COLLISION_WINDOW_MS
    ).length;

    return {
      ...def,
      dayOffset,
      date: slotDate,
      datetimeLocal: toLocalDateTimeInput(slotDate),
      timeText: formatTimeHHMM(def.hour, def.minute),
      isPast: slotMs <= cutoffMs,
      scheduledCount,
    };
  });
}

export function findNextRecommendedSlot(
  platforms: string[],
  scheduledIsoList: string[],
  now: Date = new Date()
): ResolvedPrimeSlot {
  let firstFuture: ResolvedPrimeSlot | null = null;
  for (let offset = 0; offset <= 2; offset += 1) {
    const slots = buildPrimeSlotsForDay(offset, platforms, scheduledIsoList, now);
    for (const slot of slots) {
      if (!slot.isPast) {
        if (!firstFuture) firstFuture = slot;
        if (slot.scheduledCount === 0) {
          return slot;
        }
      }
    }
  }
  return firstFuture || buildPrimeSlotsForDay(1, platforms, scheduledIsoList, now)[0];
}

export function formatDayOffsetShort(dayOffset: number): string {
  if (dayOffset === 0) return "Hari ini";
  if (dayOffset === 1) return "Besok";
  if (dayOffset === 2) return "Lusa";
  return `+${dayOffset} hari`;
}

export function formatScheduleSummary(datetimeLocal: string): string {
  if (!datetimeLocal) return "";
  const parsed = new Date(datetimeLocal);
  if (Number.isNaN(parsed.getTime())) return "";
  const datePart = new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(parsed);
  const timePart = formatTimeHHMM(parsed.getHours(), parsed.getMinutes());
  return `${datePart}, ${timePart}`;
}
