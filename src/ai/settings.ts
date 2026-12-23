/** Local AI settings. Kept apart from the profile so an exported profile doesn't carry them. */
export interface AiSettings {
  enabled: boolean;
  /** Ollama model name, e.g. "qwen3:14b". */
  model: string;
}

const KEY = 'ai';

export async function loadAiSettings(): Promise<AiSettings> {
  const stored = (await chrome.storage.local.get(KEY))[KEY] as Partial<AiSettings> | undefined;
  return { enabled: stored?.enabled ?? false, model: stored?.model ?? '' };
}

export async function saveAiSettings(settings: AiSettings): Promise<void> {
  await chrome.storage.local.set({ [KEY]: settings });
}
