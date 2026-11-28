import { useEffect, useState } from 'react';
import type { Message } from '@/core/messages';

async function sendToActiveTab(msg: Message): Promise<Message | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return undefined;
  return chrome.tabs.sendMessage<Message, Message>(tab.id, msg).catch(() => undefined);
}

const SITE_NAMES: Record<string, string> = {
  greenhouse: 'Greenhouse',
  workday: 'Workday',
  ashby: 'Ashby',
  icims: 'iCIMS',
  lever: 'Lever',
  avature: 'Avature',
};

interface Detected {
  adapter: string;
  step: string | null;
  multiStep: boolean;
}

export function App() {
  const [detected, setDetected] = useState<Detected | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const apply = (res: Message | undefined) => {
    setDetected(
      res?.type === 'DETECT_RESULT' && res.adapter
        ? { adapter: res.adapter, step: res.step, multiStep: res.multiStep }
        : null,
    );
  };
  const recheck = () => void sendToActiveTab({ type: 'DETECT' }).then(apply);

  // Re-detect whenever the active tab changes or reloads (an external system, so an effect).
  useEffect(() => {
    const detect = () =>
      void sendToActiveTab({ type: 'DETECT' }).then((res) => {
        apply(res);
        setResult(null);
      });
    detect();
    chrome.tabs.onActivated.addListener(detect);
    chrome.tabs.onUpdated.addListener(detect);
    return () => {
      chrome.tabs.onActivated.removeListener(detect);
      chrome.tabs.onUpdated.removeListener(detect);
    };
  }, []);

  async function fill() {
    setBusy(true);
    setResult(null);
    const res = await sendToActiveTab({ type: 'FILL' });
    setBusy(false);
    if (res?.type !== 'FILL_RESULT') {
      setResult('Something went wrong filling this page. Reload the page and try again.');
      return;
    }
    if (res.notice) {
      setResult(res.notice);
      return;
    }
    const resume =
      res.resumeAttached === null
        ? ''
        : res.resumeAttached
          ? ' Resume attached.'
          : ' Resume not attached.';
    const gaps =
      res.unfilled === 0
        ? ' Every required field has an answer.'
        : ` ${res.unfilled} required field${res.unfilled === 1 ? '' : 's'} need you (outlined in red).`;
    const next = res.multiStep
      ? ' Review, go to the next step yourself, then Fill again there.'
      : ' Review, then click Submit yourself.';
    const missing = res.noAnswer?.length
      ? ` Your profile has no answer for: ${res.noAnswer.join(', ')}. Add them in Edit profile to fill them next time.`
      : '';
    setResult(`Filled ${res.filled} fields.${resume}${gaps}${missing}${next}`);
    recheck();
  }

  const site = detected ? (SITE_NAMES[detected.adapter] ?? detected.adapter) : null;

  return (
    <main className="panel">
      <h1>HireMeHelper</h1>
      {detected ? (
        <>
          <p>
            <strong>{site}</strong> application found
            {detected.step ? (
              <>
                {' '}
                — <strong>{detected.step}</strong>
              </>
            ) : null}
            .
          </p>
          {detected.multiStep && <p className="hint">{site} fills one step at a time.</p>}
          <button className="primary" onClick={fill} disabled={busy}>
            {busy ? 'Filling…' : detected.multiStep ? 'Fill this step' : 'Fill this application'}
          </button>
        </>
      ) : (
        <>
          <p className="hint">
            Open a job application on Greenhouse, Workday, Ashby, iCIMS, Lever or Avature. On
            Workday and iCIMS, start the application and sign in first.
          </p>
          <button onClick={recheck}>Check this page again</button>
        </>
      )}
      {result && <p className="result">{result}</p>}
      <p>
        <button onClick={() => chrome.runtime.openOptionsPage()}>Edit profile</button>
      </p>
    </main>
  );
}
