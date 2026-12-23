import { useEffect, useState } from 'react';
import {
  loadApplications,
  localDate,
  saveApplications,
  toCsv,
  type Application,
} from '@/applications/log';
import { Section } from './parts';

/** The local application tracker. Changes save at once, apart from the profile's Save. */
export function Applications() {
  const [list, setList] = useState<Application[] | null>(null);

  useEffect(() => {
    const load = () => void loadApplications().then(setList);
    load();
    chrome.storage.local.onChanged.addListener(load);
    return () => chrome.storage.local.onChanged.removeListener(load);
  }, []);

  // The panel links to #applications, which exists only once this has loaded.
  const ready = list !== null;
  useEffect(() => {
    if (ready && location.hash === '#applications')
      document.getElementById('applications')?.scrollIntoView();
  }, [ready]);

  if (!list) return null;

  function change(next: Application[]) {
    setList(next);
    void saveApplications(next);
  }

  function download() {
    // The mark at the start makes Excel read accents correctly.
    const url = URL.createObjectURL(new Blob(['\uFEFF', toCsv(list!)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `applications-${localDate(new Date().toISOString())}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  return (
    <Section title={`Applications (${list.length})`} id="applications">
      <p className="hint">
        Jobs are added when you fill a form, and marked submitted when you press Submit. The list
        stays in this browser.
      </p>
      {list.length > 0 && (
        <>
          <div className="table">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Job</th>
                  <th>Company</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a.id}>
                    <td>{localDate(a.date)}</td>
                    <td>
                      <a href={a.url} target="_blank" rel="noreferrer">
                        {a.title || 'Untitled job'}
                      </a>
                    </td>
                    <td>{a.company}</td>
                    <td>
                      <select
                        aria-label={`Status of ${a.title || a.company}`}
                        value={a.status}
                        onChange={(e) => {
                          const status = e.target.value as Application['status'];
                          change(list.map((x) => (x.id === a.id ? { ...x, status } : x)));
                        }}
                      >
                        <option value="filled">Filled</option>
                        <option value="submitted">Submitted</option>
                      </select>
                    </td>
                    <td>
                      <button
                        aria-label={`Remove ${a.title || a.company}`}
                        onClick={() => change(list.filter((x) => x.id !== a.id))}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button onClick={download}>Export CSV</button>
        </>
      )}
    </Section>
  );
}
