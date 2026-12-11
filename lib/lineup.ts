export const originalModels = [
  "openai/gpt-4.1-nano",
  "google/gemini-2.5-flash-lite",
  "mistralai/mistral-small-3.2-24b-instruct",
  "qwen/qwen3-30b-a3b-instruct-2507",
];
export const launchModels = [
  "google/gemma-4-31b-it",
  "deepseek/deepseek-v4.1-flash",
  "qwen/qwen4-35b-a3b",
  "xiaomi/mimo-v2.6-flash",
];

export const firstPublicDay = "2026-12-14";
export const rotatingPoets = [
  ...launchModels,
  "mistralai/mistral-small-3.2-24b-instruct",
  "openai/gpt-4.1-nano",
];

// Count weekdays relative to launch Monday, including dates before launch.
function weekdayOffset(day: string) {
  const days = (Date.parse(day) - Date.parse(firstPublicDay)) / 86_400_000;
  const weeks = Math.floor(days / 7);
  return weeks * 5 + (days - weeks * 7);
}

function rotatingLineup(offset: number) {
  const count = rotatingPoets.length;
  const start = ((offset % count) + count) % count;
  return Array.from(
    { length: 4 },
    (_, seat) => rotatingPoets[(start + seat) % count],
  );
}

export function editionLineup(day: string) {
  return day < firstPublicDay
    ? originalModels
    : rotatingLineup(weekdayOffset(day));
}

export function sampleLineup(day: string) {
  // The Friday rehearsal uses the same opening four as launch Monday.
  return day < firstPublicDay
    ? rotatingLineup(weekdayOffset(day) + 1)
    : editionLineup(day);
}
