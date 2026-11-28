import { useEffect, useState } from 'react';
import type { Message } from '@/core/messages';

async function sendToActiveTab(msg: Message): Promise<Message | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return undefined;
  return chrome.tabs.sendMessage<Message, Message>(tab.id, msg).catch(() => undefined);
}

export function App() {
  const [detected, setDetected] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Re-detect whenever the active tab changes or reloads (an external system, so an effect).
  useEffect(() => {
    const detect = () =>
      void sendToActiveTab({ type: 'DETECT' }).then((res) => {
        setDetected(res?.type === 'DETECT_RESULT' ? res.adapter : null);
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
    const res = await sendToActiveTab({ type: 'FILL' });
    setBusy(false);
    if (res?.type !== 'FILL_RESULT') {
      setResult('Something went wrong filling this page.');
      return;
    }
    const resume = res.resumeAttached ? 'Resume attached.' : 'Resume not attached.';
    const gaps =
      res.unfilled === 0
        ? 'Every required field has an answer.'
        : `${res.unfilled} required field${res.unfilled === 1 ? '' : 's'} need you (outlined in red).`;
    setResult(`Filled ${res.filled} fields. ${resume} ${gaps} Review, then click Submit yourself.`);
  }

  return (
    <main className="panel">
      <h1>HireMeHelper</h1>
      {detected ? (
        <>
          <p>
            Application form found (<strong>{detected}</strong>).
          </p>
          <button className="primary" onClick={fill} disabled={busy}>
            {busy ? 'Filling…' : 'Fill this application'}
          </button>
        </>
      ) : (
        <p className="hint">
          Open a job application on Greenhouse to get started. More sites are coming.
        </p>
      )}
      {result && <p className="result">{result}</p>}
      <p>
        <button onClick={() => chrome.runtime.openOptionsPage()}>Edit profile</button>
      </p>
    </main>
  );
}
