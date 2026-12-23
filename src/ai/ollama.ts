/**
 * Client for Ollama on this computer. The address is fixed to the loopback interface, so
 * a draft request can't be pointed at another machine.
 *
 * Call it from extension pages (side panel, options), not the background worker: loading a
 * large model can take a minute, longer than Chrome lets a worker wait for a response.
 */
export const OLLAMA_URL = 'http://127.0.0.1:11434';
/** Match pattern for the optional host permission; must equal the one in the manifest. */
export const OLLAMA_PERMISSION = `${OLLAMA_URL}/*`;

/** Fixed, because Ollama reloads the model whenever the context size changes. */
const CONTEXT_TOKENS = 12288;

export type OllamaProblem =
  /** Nothing answers on the port. */
  | 'not-running'
  /** Ollama refuses this extension until OLLAMA_ORIGINS allows it. */
  | 'blocked'
  | 'failed';

export class OllamaError extends Error {
  constructor(
    readonly problem: OllamaProblem,
    message: string,
  ) {
    super(message);
    this.name = 'OllamaError';
  }
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  model: string;
  messages: ChatMessage[];
  maxTokens: number;
  signal?: AbortSignal;
  /** Called with the whole text so far each time more arrives. */
  onText?: (text: string) => void;
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${OLLAMA_URL}${path}`, init);
  } catch (e) {
    if (init?.signal?.aborted) throw e;
    throw new OllamaError('not-running', 'Ollama isn’t answering. Start it and try again.');
  }
  if (res.status === 403) {
    throw new OllamaError(
      'blocked',
      'Ollama is running but refuses this extension. Set OLLAMA_ORIGINS (see Edit profile, AI drafting).',
    );
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new OllamaError('failed', `Ollama: ${body?.error ?? `error ${res.status}`}`);
  }
  return res;
}

const post = (body: unknown, signal?: AbortSignal): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
  signal,
});

/** Installed models that can write text. Throws OllamaError when drafting wouldn't work. */
export async function listModels(): Promise<string[]> {
  const res = await request('/api/tags');
  const { models = [] } = (await res.json()) as {
    models?: Array<{ name: string; capabilities?: string[] }>;
  };
  const names = models
    .filter((m) => !m.capabilities || m.capabilities.includes('completion'))
    .map((m) => m.name);
  // Chrome sends no Origin on a GET, so only a POST shows whether Ollama accepts us.
  if (names[0]) await request('/api/show', post({ model: names[0] }));
  return names;
}

/** Streams a reply. `truncated` means it hit maxTokens and stops mid-thought. */
export async function chat(options: ChatOptions): Promise<{ text: string; truncated: boolean }> {
  const res = await request(
    '/api/chat',
    post(
      {
        model: options.model,
        messages: options.messages,
        stream: true,
        // Reasoning models would otherwise spend the token budget thinking.
        think: false,
        keep_alive: '10m',
        options: { num_ctx: CONTEXT_TOKENS, num_predict: options.maxTokens, temperature: 0.4 },
      },
      options.signal,
    ),
  );

  let raw = '';
  let buffer = '';
  let doneReason: string | null = null;
  const readLine = (line: string) => {
    if (!line.trim()) return;
    const part = JSON.parse(line) as {
      message?: { content?: string };
      done?: boolean;
      done_reason?: string;
      error?: string;
    };
    if (part.error) throw new OllamaError('failed', `Ollama: ${part.error}`);
    raw += part.message?.content ?? '';
    if (part.done) doneReason = part.done_reason ?? 'stop';
    options.onText?.(withoutThinking(raw));
  };

  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    lines.forEach(readLine);
    if (done) break;
  }
  readLine(buffer);

  if (doneReason === null) {
    throw new OllamaError('failed', 'Ollama stopped before the draft was finished. Try again.');
  }
  const text = withoutThinking(raw);
  if (!text) throw new OllamaError('failed', 'The model returned nothing. Try again.');
  return { text, truncated: doneReason === 'length' };
}

/** Some models print their reasoning even when asked not to. */
function withoutThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim();
}
