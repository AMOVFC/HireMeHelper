import { useEffect, useState } from 'react';
import { saveCorrection } from '@/core/corrections';
import { KEY_NAMES } from '@/core/keyNames';
import type { Message } from '@/core/messages';
import type { ProfileKey } from '@/core/profile';
import { sendToActiveTab } from './tab';

type Found = Extract<Message, { type: 'FIELDS' }>;

/** Shows how fields were matched on a site without an adapter, and remembers corrections. */
export function Fields({ pageVersion }: { pageVersion: number }) {
  const [found, setFound] = useState<Found | null>(null);
  const [changed, setChanged] = useState(false);

  useEffect(() => {
    let stale = false;
    void sendToActiveTab({ type: 'GET_FIELDS' }).then((res) => {
      if (!stale) setFound(res?.type === 'FIELDS' ? res : null);
    });
    return () => {
      stale = true;
    };
  }, [pageVersion]);

  if (!found?.fields.length) return null;
  const matched = found.fields.filter((f) => f.key).length;

  async function correct(label: string, guess: ProfileKey | null, value: string) {
    const key = value as ProfileKey | '';
    await saveCorrection(found!.host, label, key === (guess ?? '') ? undefined : key);
    setChanged(true);
    const res = await sendToActiveTab({ type: 'GET_FIELDS' });
    if (res?.type === 'FIELDS') setFound(res);
  }

  return (
    <details className="fields">
      <summary>
        Matched {matched} of {found.fields.length} fields
      </summary>
      <p className="hint">Wrong match? Pick the right answer. It’s remembered for {found.host}.</p>
      {found.fields.map((f, i) => (
        <label key={`${i} ${f.label}`}>
          <span>{f.label}</span>
          <select
            aria-label={`Answer for ${f.label}`}
            value={f.key ?? ''}
            onChange={(e) => void correct(f.label, f.guess, e.target.value)}
          >
            <option value="">Leave for me</option>
            {Object.entries(KEY_NAMES).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
      ))}
      {changed && <p role="status">Saved. Click Fill again to use it.</p>}
    </details>
  );
}
