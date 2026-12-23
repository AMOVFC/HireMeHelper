import type { Message } from '@/core/messages';

async function activeTab(): Promise<number | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id;
}

export async function sendToActiveTab(msg: Message): Promise<Message | undefined> {
  const id = await activeTab();
  if (!id) return undefined;
  return chrome.tabs.sendMessage<Message, Message>(id, msg).catch(() => undefined);
}

/**
 * Puts the filler into the page in front. Works where the user has clicked the toolbar icon
 * on this site; anywhere else Chrome refuses, and this returns false.
 */
export async function injectIntoActiveTab(): Promise<boolean> {
  const tabId = await activeTab();
  if (!tabId) return false;
  const ok: unknown = await chrome.runtime
    .sendMessage({ type: 'INJECT', tabId } satisfies Message)
    .catch(() => false);
  return ok === true;
}
