export const originalModels = [
  "openai/gpt-4.1-nano",
  "google/gemini-2.5-flash-lite",
  "mistralai/mistral-small-3.2-24b-instruct",
  "qwen/qwen3-30b-a3b-instruct-2507",
];
export const launchModels = [
  "google/gemma-4-31b-it",
  "deepseek/deepseek-v4-flash",
  "qwen/qwen3.5-9b",
  "xiaomi/mimo-v2.6-flash",
];

export const firstPublicDay = "2026-12-14";
const pool = [
  ...launchModels,
  "mistralai/mistral-small-3.2-24b-instruct",
  "openai/gpt-4.1-nano",
];

// Launch is a Monday. Advance one seat per weekday, including across weekends.
export function editionLineup(day: string) {
  if (day < firstPublicDay) return originalModels;
  const days = (Date.parse(day) - Date.parse(firstPublicDay)) / 86_400_000;
  const offset = Math.floor(days / 7) * 5 + (days % 7);
  return Array.from(
    { length: 4 },
    (_, seat) => pool[(offset + seat) % pool.length],
  );
}
