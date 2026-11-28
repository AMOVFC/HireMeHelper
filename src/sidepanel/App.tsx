import { useState } from 'react';
import type { Message } from '@/core/messages';

async function sendToActiveTab(msg: Message): Promise<Message | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return undefined;
  return chrome.tabs.sendMessage<Message, Message>(tab.id, msg).catch(() => undefined);
}

export function App() {
  const [status, setStatus] = useState('Open a job application to get started.');

  async function fill() {
    const res = await sendToActiveTab({ type: 'FILL' });
    if (res?.type === 'FILL_RESULT') {
      setStatus(
        `Filled ${res.filled} fields. ${res.unfilled} need you (outlined in red). Review, then click Submit yourself.`,
      );
    } else {
      setStatus('This page is not supported yet.');
    }
  }

  return (
    <main>
      <h1>HireMeHelper</h1>
      <p>{status}</p>
      <button onClick={fill}>Fill this application</button>
      <p>
        <button onClick={() => chrome.runtime.openOptionsPage()}>Edit profile</button>
      </p>
    </main>
  );
}
