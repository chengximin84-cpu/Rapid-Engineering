import { hintSeen, hintSeenPatch, type OnboardingStatus } from "@/lib/onboarding";

export const SIMPLE_MODE_NOTICE = "simple-mode-prompt";
export const PHONE_UPDATE_NOTICE = "phone-app-update";
export const ANNOUNCEMENT_NOTICE = "announcement";

export const NOTICES = [
  PHONE_UPDATE_NOTICE,
  SIMPLE_MODE_NOTICE,
  ANNOUNCEMENT_NOTICE,
] as const;

export type NoticeId = (typeof NOTICES)[number];
export type NoticeFacts = Record<NoticeId, boolean | null>;

export const FOLLOWERS: readonly NoticeId[] = [ANNOUNCEMENT_NOTICE];
const FOLLOWING_CARDS: readonly NoticeId[] = [ANNOUNCEMENT_NOTICE];
export const MUST_ACT: readonly NoticeId[] = [PHONE_UPDATE_NOTICE];

export function nextNotice(facts: NoticeFacts, seen: (id: NoticeId) => boolean, launch: NoticeId | null = null, closed = false): NoticeId | null {
  const launchUp = launch !== null && !closed && !seen(launch) && facts[launch] !== false;
  let held = false;
  for (const id of NOTICES) {
    if (seen(id)) continue;
    if ((closed || (launch !== null && id !== launch)) && !FOLLOWERS.includes(id)) {
      if (id !== launch && MUST_ACT.includes(id) && facts[id] !== false) held = true;
      continue;
    }
    if (FOLLOWING_CARDS.includes(id) && id !== launch && (held || launchUp)) continue;
    if (facts[id] === null) return null;
    if (facts[id]) return id;
  }
  return null;
}

const LAUNCH_KEY = "omb.launch.notice";
let launchMemory: NoticeId | null = null;
const isNotice = (id: unknown): id is NoticeId => (NOTICES as readonly unknown[]).includes(id);

export function launchNotice(): NoticeId | null {
  try {
    const id = sessionStorage.getItem(LAUNCH_KEY);
    if (isNotice(id)) return id;
  } catch {}
  return launchMemory;
}

export function markLaunchNotice(id: NoticeId): void {
  if (launchNotice()) return;
  try {
    sessionStorage.setItem(LAUNCH_KEY, id);
  } catch {
    launchMemory = id;
  }
}

const stored = (id: string): string | null => { try { return localStorage.getItem(id); } catch { return null; } };
const store = (id: string, value: string) => { try { localStorage.setItem(id, value); } catch {} };

export function noticeSeen(record: OnboardingStatus | undefined, id: string): boolean {
  return hintSeen(record, id) || stored(id) === "1";
}

export function dismissNotice(record: OnboardingStatus | undefined, id: string): { onboarding: { hintsSeen: string[] } } | null {
  store(id, "1");
  return hintSeenPatch(record, id);
}

export function dismissNotices(record: OnboardingStatus | undefined, ids: readonly string[]): { onboarding: { hintsSeen: string[] } } | null {
  const before = record?.hintsSeen ?? [];
  for (const id of ids) store(id, "1");
  const added = [...new Set(ids)].filter(id => !before.includes(id));
  return added.length ? { onboarding: { hintsSeen: [...before, ...added] } } : null;
}

export function localDay(now: number): string {
  const date = new Date(now), two = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export const phoneUpdateHint = (deviceId: string) => `${PHONE_UPDATE_NOTICE}:${deviceId.slice(0, 8)}`;

export const HOME_LINE_NOTICE = "home-line-profile";
const HOME_LINE_DAYS = 3, HOME_LINE_SPAN_DAYS = 7;
const homeLineDayHint = (day: string) => `${HOME_LINE_NOTICE}:day-${day}`;
const homeLineDays = (record: OnboardingStatus | undefined) => (record?.hintsSeen ?? [])
  .filter(id => id.startsWith(`${HOME_LINE_NOTICE}:day-`)).map(id => id.slice(`${HOME_LINE_NOTICE}:day-`.length))
  .filter(day => /^\d{4}-\d{2}-\d{2}$/.test(day)).sort();
const dayNumber = (day: string) => { const [year, month, date] = day.split("-").map(Number); return Math.round(new Date(year!, month! - 1, date!).getTime() / 86_400_000); };

export function homeLineStage(record: OnboardingStatus | undefined, now: number): "due" | "done" {
  if (hintSeen(record, HOME_LINE_NOTICE)) return "done";
  const days = homeLineDays(record), today = localDay(now);
  if (days.includes(today)) return "due";
  if (days.length >= HOME_LINE_DAYS) return "done";
  return days.length && dayNumber(today) - dayNumber(days[0]!) >= HOME_LINE_SPAN_DAYS ? "done" : "due";
}

export function homeLineShown(record: OnboardingStatus | undefined, now: number): { onboarding: { hintsSeen: string[] } } | null {
  return homeLineStage(record, now) === "due" ? hintSeenPatch(record, homeLineDayHint(localDay(now))) : null;
}

export const LAUNCHED_AT = Date.now();

export function usedBefore(
  bots: ReadonlyArray<{ tasks?: ReadonlyArray<{ createdAt?: number; usage?: { turns: number } }> }>,
  launchedAt = LAUNCHED_AT,
): boolean {
  return bots.some(bot => bot.tasks?.some(task => (task.createdAt ?? Infinity) < launchedAt && (task.usage?.turns ?? 0) > 0) ?? false);
}
