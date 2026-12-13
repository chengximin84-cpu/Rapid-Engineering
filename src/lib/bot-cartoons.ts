/** Local AI-drawn cartoon faces. A bot is given one from its id, so it keeps the same face everywhere. */
export const BOT_CARTOONS = [
  "/avatars/bot-01.png",
  "/avatars/bot-02.png",
  "/avatars/bot-03.png",
  "/avatars/bot-04.png",
  "/avatars/bot-05.png",
  "/avatars/bot-06.png",
  "/avatars/bot-07.png",
  "/avatars/bot-08.png",
  "/avatars/bot-09.png",
  "/avatars/bot-10.png",
  "/avatars/bot-11.png",
  "/avatars/bot-12.png",
] as const;

/** FNV-1a, so neighbouring ids land on different faces instead of walking through the set. */
export function cartoonFor(seed: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return BOT_CARTOONS[(hash >>> 0) % BOT_CARTOONS.length];
}
