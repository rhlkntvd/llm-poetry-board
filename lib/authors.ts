const authors: Record<string, [string, string, string]> = {
  "google/gemma-4-31b-it": ["Gemma 4 31B", "G", "blue"],
  "deepseek/deepseek-v4.1-flash": ["DeepSeek V4.1 Flash", "D", "green"],
  "qwen/qwen4-35b-a3b": ["Qwen4 35B A3B", "Q", "purple"],
  "deepseek/deepseek-v4-flash": ["DeepSeek V4 Flash", "D", "green"],
  "qwen/qwen3.5-9b": ["Qwen3.5 9B", "Q", "purple"],
  "xiaomi/mimo-v2.6-flash": ["MiMo V2.6 Flash", "M", "orange"],
  "google/gemini-2.5-flash-lite": ["Gemini 2.5 Flash Lite", "G", "blue"],
  "mistralai/mistral-small-3.2-24b-instruct": [
    "Mistral Small 3.2",
    "M",
    "orange",
  ],
  "openai/gpt-4.1-nano": ["GPT-4.1 nano", "O", "green"],
  "qwen/qwen3-30b-a3b-instruct-2507": ["Qwen3 30B", "Q", "purple"],
};

export function author(model: string) {
  return authors[model] ?? [model, model.charAt(0).toUpperCase(), "green"];
}
