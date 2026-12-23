import { useEffect, useState } from 'react';
import { listModels, OLLAMA_PERMISSION, OllamaError, type OllamaProblem } from '@/ai/ollama';
import { loadAiSettings, saveAiSettings, type AiSettings } from '@/ai/settings';
import { Field, Section } from './parts';

/** Turns AI drafting on and off. Saves by itself, unlike the profile around it. */
export function AiSection() {
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [problem, setProblem] = useState<OllamaProblem | null>(null);
  const [message, setMessage] = useState('');

  const show = (found: string[]) => {
    setModels(found);
    setProblem(null);
    setMessage(
      found.length ? 'Connected to Ollama.' : 'Ollama has no models yet. Install one, then retry.',
    );
  };
  const fail = (e: unknown) => {
    setProblem(e instanceof OllamaError ? e.problem : 'failed');
    setMessage((e as Error).message);
  };

  useEffect(() => {
    loadAiSettings().then((s) => {
      setSettings(s);
      if (s.enabled) listModels().then(show, fail);
    });
  }, []);

  if (!settings) return null;

  const save = (next: AiSettings) => {
    setSettings(next);
    void saveAiSettings(next);
  };

  async function connect() {
    // Chrome only shows the permission prompt straight from a click, so this comes first.
    const granted = await chrome.permissions.request({ origins: [OLLAMA_PERMISSION] });
    if (!granted) {
      setMessage('Chrome needs that permission to reach Ollama on this computer.');
      return;
    }
    setMessage('Connecting…');
    try {
      const found = await listModels();
      show(found);
      const model = found.includes(settings!.model) ? settings!.model : (found[0] ?? '');
      save({ enabled: found.length > 0, model });
    } catch (e) {
      fail(e);
    }
  }

  async function turnOff() {
    save({ ...settings!, enabled: false });
    setProblem(null);
    setMessage('AI drafting is off.');
    await chrome.permissions.remove({ origins: [OLLAMA_PERMISSION] });
  }

  return (
    <Section title="AI drafting">
      <p className="hint">
        Drafts written answers and cover letters with Ollama, running on this computer. Nothing is
        sent over the internet. You review and insert every draft. These settings save by
        themselves.
      </p>
      {settings.enabled && (
        <Field label="Model">
          <select
            value={settings.model}
            onChange={(e) => save({ ...settings, model: e.target.value })}
          >
            {[...new Set([settings.model, ...models])].filter(Boolean).map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Field>
      )}
      <button onClick={connect}>
        {settings.enabled ? 'Check connection' : 'Connect to Ollama'}
      </button>{' '}
      {settings.enabled && <button onClick={turnOff}>Turn off</button>}
      {message && <p role="status">{message}</p>}
      {problem === 'blocked' && <AllowExtension />}
      {problem === 'not-running' && (
        <p className="hint">
          Install Ollama from ollama.com if you don’t have it, then start it and connect again.
        </p>
      )}
    </Section>
  );
}

function AllowExtension() {
  const origin = `chrome-extension://${chrome.runtime.id}`;
  return (
    <div className="hint">
      <p>
        Ollama only accepts programs it knows. On Windows, run this in PowerShell, then quit Ollama
        from the system tray and start it again:
      </p>
      <p>
        <code>{`setx OLLAMA_ORIGINS "${origin}"`}</code>
      </p>
      <p>
        On a Mac, run <code>{`launchctl setenv OLLAMA_ORIGINS "${origin}"`}</code> and restart
        Ollama. If you already set OLLAMA_ORIGINS, add this address to it, separated by a comma.
      </p>
    </div>
  );
}
