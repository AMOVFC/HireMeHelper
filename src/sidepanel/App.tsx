import { useCallback, useEffect, useState } from 'react';
import type { Message } from '@/core/messages';
import { localDate } from '@/applications/log';
import { Drafts } from './Drafts';
import { Fields } from './Fields';
import { injectIntoActiveTab, sendToActiveTab } from './tab';

const SITE_NAMES: Record<string, string> = {
  greenhouse: 'Greenhouse',
  workday: 'Workday',
  ashby: 'Ashby',
  icims: 'iCIMS',
  lever: 'Lever',
  avature: 'Avature',
  generic: 'This site',
};

interface Detected {
  adapter: string;
  step: string | null;
  multiStep: boolean;
  submitted: string | null;
}

export function App() {
  const [detected, setDetected] = useState<Detected | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Goes up whenever the page may have changed, so the question list reloads. */
  const [pageVersion, setPageVersion] = useState(0);

  const apply = useCallback((res: Message | undefined) => {
    setDetected(
      res?.type === 'DETECT_RESULT' && res.adapter
        ? {
            adapter: res.adapter,
            step: res.step,
            multiStep: res.multiStep,
            submitted: res.submitted,
          }
        : null,
    );
    setPageVersion((v) => v + 1);
  }, []);
  /** Looks at the page, putting the filler in first where the user has allowed it. */
  const look = useCallback(async () => {
    let res = await sendToActiveTab({ type: 'DETECT' });
    if (!res && (await injectIntoActiveTab())) res = await sendToActiveTab({ type: 'DETECT' });
    apply(res);
  }, [apply]);
  const recheck = () => void look();

  // Re-detect whenever the active tab changes or reloads (an external system, so an effect).
  useEffect(() => {
    const detect = () => void look();
    const onActivated = () => {
      setResult(null);
      detect();
    };
    // Every tab in the browser reports here, many times per load. Only the one in front
    // matters, and only a new page makes the last Fill's summary out of date.
    const onUpdated = (_tabId: number, change: { status?: string }, tab: chrome.tabs.Tab) => {
      if (!tab.active || !change.status) return;
      if (change.status === 'loading') setResult(null);
      detect();
    };
    detect();
    const onMessage = (msg: Message) => {
      // Just put in by a click on the toolbar icon.
      if (msg.type === 'PAGE_READY') void sendToActiveTab({ type: 'DETECT' }).then(apply);
    };
    chrome.runtime.onMessage.addListener(onMessage);
    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    return () => {
      chrome.runtime.onMessage.removeListener(onMessage);
      chrome.tabs.onActivated.removeListener(onActivated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
    };
  }, [apply, look]);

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
        : ` ${res.unfilled} required field${res.unfilled === 1 ? '' : 's'} need${res.unfilled === 1 ? 's' : ''} you (outlined in red).`;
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
            {detected.adapter === 'generic' ? (
              'Found a form to fill'
            ) : (
              <>
                <strong>{site}</strong> application found
              </>
            )}
            {detected.step ? (
              <>
                {' '}
                — <strong>{detected.step}</strong>
              </>
            ) : null}
            .
          </p>
          {detected.submitted && (
            <p className="warning">You already applied here on {localDate(detected.submitted)}.</p>
          )}
          {detected.adapter === 'generic' && (
            <p className="hint">This site isn’t one we know, so check the answers closely.</p>
          )}
          {detected.multiStep && <p className="hint">{site} fills one step at a time.</p>}
          <button className="primary" onClick={fill} disabled={busy}>
            {busy ? 'Filling…' : detected.multiStep ? 'Fill this step' : 'Fill this application'}
          </button>
        </>
      ) : (
        <>
          <p className="hint">
            Open a job application. Greenhouse, Workday, Ashby, iCIMS, Lever and Avature work on
            their own. On any other site, click the HireMeHelper icon in Chrome’s toolbar while the
            form is open. On Workday and iCIMS, start the application and sign in first.
          </p>
          <button onClick={recheck}>Check this page again</button>
        </>
      )}
      {result && <p className="result">{result}</p>}
      {detected?.adapter === 'generic' && <Fields pageVersion={pageVersion} />}
      <Drafts pageVersion={pageVersion} />
      <p>
        <button onClick={() => chrome.runtime.openOptionsPage()}>Edit profile</button>{' '}
        <button
          onClick={() =>
            void chrome.tabs.create({
              url: chrome.runtime.getURL('src/options/index.html#applications'),
            })
          }
        >
          Applications
        </button>
      </p>
    </main>
  );
}
