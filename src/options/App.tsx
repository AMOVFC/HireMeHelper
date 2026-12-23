import { useEffect, useState } from 'react';
import { MAX_BACKGROUND } from '@/ai/draft';
import { DECLINE, emptyProfile, type Profile, type ProfileKey } from '@/core/profile';
import { deleteResume, loadResume, saveResume } from '@/core/resume';
import { AiSection } from './AiSection';
import { Applications } from './Applications';
import { Field, Section } from './parts';
import { exportProfile, importProfile, loadProfile, saveProfile } from '@/core/storage';

type Contact = Profile['contact'];

const CONTACT_FIELDS: Array<[keyof Contact, string, string?]> = [
  ['firstName', 'Preferred first name'],
  ['lastName', 'Preferred last name'],
  ['email', 'Email', 'email'],
  ['phone', 'Phone', 'tel'],
  ['phoneType', 'Phone type (Mobile, Home…)'],
  ['addressLine1', 'Street address'],
  ['city', 'City'],
  ['state', 'State / province'],
  ['postalCode', 'Postal code'],
  ['country', 'Country'],
  ['linkedin', 'LinkedIn URL', 'url'],
  ['github', 'GitHub URL', 'url'],
  ['website', 'Website', 'url'],
];

const EEO_CHOICES: Record<keyof Profile['eeo'], [string, string[]]> = {
  gender: ['Gender', ['Male', 'Female', 'Non-binary']],
  hispanic: ['Hispanic or Latino', ['Yes', 'No']],
  race: [
    'Race',
    [
      'American Indian or Alaska Native',
      'Asian',
      'Black or African American',
      'Native Hawaiian or Other Pacific Islander',
      'White',
      'Two or More Races',
    ],
  ],
  veteran: [
    'Veteran status',
    [
      'I am not a protected veteran',
      'I identify as one or more of the classifications of protected veteran',
    ],
  ],
  disability: ['Disability', ['No, I do not have a disability', 'Yes, I have a disability']],
};

const FALLBACK_FIELDS: Array<[ProfileKey, string, string]> = [
  ['education.major', 'Major / discipline', 'Computer Science, Engineering'],
  ['education.degree', 'Degree', "Bachelor's Degree, Bachelor of Science"],
  ['education.school', 'School', 'NYU, New York University (NYU)'],
];

export function App() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [resumeName, setResumeName] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  useEffect(() => {
    loadProfile().then(setProfile);
    loadResume().then((r) => setResumeName(r?.name ?? null));
  }, []);

  if (!profile) return <p>Loading…</p>;

  const update = (fn: (p: Profile) => void) => {
    const next = structuredClone(profile);
    fn(next);
    setProfile(next);
    setStatus('Unsaved changes');
  };

  async function save() {
    await saveProfile(profile!);
    setStatus('Saved');
  }

  function download() {
    const blob = new Blob([exportProfile(profile!)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'hiremehelper-profile.json';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function upload(file: File) {
    try {
      const next = importProfile(await file.text());
      setProfile(next);
      await saveProfile(next);
      setStatus('Imported and saved');
    } catch (e) {
      setStatus(`Import failed: ${(e as Error).message}`);
    }
  }

  return (
    <main className="options">
      <header>
        <h1>Your profile</h1>
        <p>Everything here stays in this browser. There is no account and no server.</p>
      </header>

      <Section title="Contact">
        {CONTACT_FIELDS.map(([key, label, type]) => (
          <Field key={key} label={label}>
            <input
              type={type ?? 'text'}
              value={profile.contact[key]}
              onChange={(e) => update((p) => void (p.contact[key] = e.target.value))}
            />
          </Field>
        ))}
      </Section>

      <Section title="Legal name">
        <p className="hint">
          Used where a form asks for your legal name (Workday’s Legal Name, “Legal first name”,
          “Surname”, signatures). Everywhere else gets your preferred name above. Put every given
          name and every surname in, spaces and all. Leave blank if your legal name is the same.
        </p>
        <Field label="Given names (all)">
          <input
            placeholder="e.g. Maria Luisa"
            value={profile.legalName.first}
            onChange={(e) => update((p) => void (p.legalName.first = e.target.value))}
          />
        </Field>
        <Field label="Middle names">
          <input
            placeholder="Only if forms should get them separately"
            value={profile.legalName.middle}
            onChange={(e) => update((p) => void (p.legalName.middle = e.target.value))}
          />
        </Field>
        <Field label="Surnames (all)">
          <input
            placeholder="e.g. Garcia Lopez de la Vega"
            value={profile.legalName.last}
            onChange={(e) => update((p) => void (p.legalName.last = e.target.value))}
          />
        </Field>
      </Section>

      <Section title="Resume">
        <p>{resumeName ? `Attached on every application: ${resumeName}` : 'No resume yet.'}</p>
        <input
          type="file"
          accept=".pdf,.doc,.docx"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            await saveResume(file);
            setResumeName(file.name);
          }}
        />
        {resumeName && (
          <button
            onClick={async () => {
              await deleteResume();
              setResumeName(null);
            }}
          >
            Remove
          </button>
        )}
      </Section>

      <Section title="Common questions">
        <Field label="How did you hear about us?">
          <input
            placeholder="LinkedIn"
            value={profile.misc.howDidYouHear}
            onChange={(e) => update((p) => void (p.misc.howDidYouHear = e.target.value))}
          />
        </Field>
        <YesNo
          label="Previously worked at the company"
          value={profile.misc.previouslyWorkedHere}
          onChange={(v) => update((p) => void (p.misc.previouslyWorkedHere = v))}
        />
        <YesNo
          label="At least 18 years old"
          value={profile.misc.over18}
          onChange={(v) => update((p) => void (p.misc.over18 = v))}
        />
        <Field label="When can you start?">
          <input
            placeholder="June 1, 2027"
            value={profile.misc.availableFrom}
            onChange={(e) => update((p) => void (p.misc.availableFrom = e.target.value))}
          />
        </Field>
        <p className="hint">
          Workday searches its own list for “how did you hear”, so a short word like LinkedIn works
          best.
        </p>
      </Section>

      <Section title="Work authorization and location">
        <YesNo
          label="Authorized to work in the US"
          value={profile.authorization.authorizedToWork}
          onChange={(v) => update((p) => void (p.authorization.authorizedToWork = v))}
        />
        <YesNo
          label="Need visa sponsorship now or later"
          value={profile.authorization.needsSponsorship}
          onChange={(v) => update((p) => void (p.authorization.needsSponsorship = v))}
        />
        <YesNo
          label="Willing to relocate"
          value={profile.logistics.willingToRelocate}
          onChange={(v) => update((p) => void (p.logistics.willingToRelocate = v))}
        />
        <YesNo
          label="OK working on-site or hybrid"
          value={profile.logistics.onsiteOk}
          onChange={(v) => update((p) => void (p.logistics.onsiteOk = v))}
        />
        <p className="hint">
          “Do you already live in …?” is answered Yes only when the question names your city above.
          Otherwise it’s left for you.
        </p>
      </Section>

      <Section title="Education">
        <Rows
          items={profile.education}
          empty={{ school: '', degree: '', major: '', start: '', gradYear: '' }}
          fields={[
            ['school', 'School'],
            ['degree', 'Degree'],
            ['major', 'Major'],
            ['start', 'Start (2021)'],
            ['gradYear', 'Graduation (2027-05)'],
            ['gpa', 'GPA'],
          ]}
          onChange={(items) => update((p) => void (p.education = items))}
        />
        <p className="hint">The first row is used when a form asks for one school.</p>
      </Section>

      <Section title="Fallback answers">
        <p className="hint">
          When a dropdown doesn’t list your answer, these are tried in order. Separate with commas.
        </p>
        {FALLBACK_FIELDS.map(([key, label, placeholder]) => (
          <Field key={key} label={label}>
            <input
              placeholder={placeholder}
              value={(profile.fallbacks[key] ?? []).join(', ')}
              onChange={(e) =>
                update(
                  (p) =>
                    void (p.fallbacks[key] = e.target.value.split(',').map((s) => s.trimStart())),
                )
              }
            />
          </Field>
        ))}
      </Section>

      <Section title="Work experience">
        <Rows
          items={profile.work}
          empty={{ company: '', title: '', start: '', end: '', summary: '' }}
          fields={[
            ['company', 'Company'],
            ['title', 'Title'],
            ['start', 'Start (2025-06)'],
            ['end', 'End (blank = current)'],
            ['summary', 'Description'],
          ]}
          onChange={(items) => update((p) => void (p.work = items))}
        />
      </Section>

      <Section title="Background for AI drafts">
        <p className="hint">
          Paste your resume text, then add projects and a few stories: what happened, what you did,
          how it turned out. Drafts may only use facts from here and from your work and education
          above, so the more you write, the better they get.
        </p>
        <textarea
          aria-label="Background for AI drafts"
          rows={12}
          value={profile.background}
          onChange={(e) => update((p) => void (p.background = e.target.value))}
        />
        {profile.background.length > MAX_BACKGROUND && (
          <p className="warning">
            Only the first {MAX_BACKGROUND.toLocaleString()} characters are used. You have{' '}
            {profile.background.length.toLocaleString()}.
          </p>
        )}
      </Section>

      <AiSection />

      <Section title="Saved answers">
        <p className="hint">
          Matched by question text. Used for questions the profile can’t answer.
        </p>
        <SavedAnswers
          value={profile.savedAnswers}
          onChange={(answers) => update((p) => void (p.savedAnswers = answers))}
        />
      </Section>

      <Section title="Voluntary self-identification">
        <p className="hint">Defaults to “decline”. Change only if you want to answer.</p>
        {(Object.keys(EEO_CHOICES) as Array<keyof Profile['eeo']>).map((key) => {
          const [label, choices] = EEO_CHOICES[key];
          return (
            <Field key={key} label={label}>
              <select
                value={profile.eeo[key]}
                onChange={(e) => update((p) => void (p.eeo[key] = e.target.value))}
              >
                {[DECLINE, ...choices].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
          );
        })}
      </Section>

      <Applications />

      <footer className="actions">
        <button className="primary" onClick={save}>
          Save
        </button>
        <button onClick={download}>Export JSON</button>
        <label className="button">
          Import JSON
          <input
            type="file"
            accept="application/json"
            hidden
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
        </label>
        <button
          onClick={() => {
            if (confirm('Clear the whole profile? Export it first if you want a copy.')) {
              setProfile(emptyProfile());
              setStatus('Cleared (not saved yet)');
            }
          }}
        >
          Clear
        </button>
        <span className="status">{status}</span>
      </footer>
    </main>
  );
}

function YesNo(props: {
  label: string;
  value: boolean | null;
  onChange: (v: boolean | null) => void;
}) {
  const v = props.value === null ? '' : props.value ? 'yes' : 'no';
  return (
    <Field label={props.label}>
      <select
        value={v}
        onChange={(e) => props.onChange(e.target.value === '' ? null : e.target.value === 'yes')}
      >
        <option value="">Leave for me</option>
        <option value="yes">Yes</option>
        <option value="no">No</option>
      </select>
    </Field>
  );
}

/**
 * The rows are kept here, not rebuilt from the profile: there, answers are keyed by question,
 * so a question half-typed to the same text as another would replace that one's answer.
 */
function SavedAnswers(props: {
  value: Record<string, string>;
  onChange: (value: Record<string, string>) => void;
}) {
  const toRows = (v: Record<string, string>) =>
    Object.entries(v).map(([question, answer]) => ({ question, answer }));
  const toRecord = (rows: Array<{ question: string; answer: string }>) => {
    const out: Record<string, string> = {};
    for (const r of rows) if (r.question.trim()) out[r.question] ??= r.answer;
    return out;
  };
  const [rows, setRows] = useState(() => toRows(props.value));
  const [sent, setSent] = useState(props.value);
  // Import and Clear replace the profile from outside.
  if (JSON.stringify(props.value) !== JSON.stringify(sent)) {
    setSent(props.value);
    setRows(toRows(props.value));
  }
  const questions = rows.map((r) => r.question.trim()).filter(Boolean);
  const repeated = questions.find((q, i) => questions.indexOf(q) !== i);
  return (
    <>
      <Rows
        items={rows}
        empty={{ question: '', answer: '' }}
        fields={[
          ['question', 'Question'],
          ['answer', 'Answer'],
        ]}
        onChange={(items) => {
          const next = toRecord(items);
          setRows(items);
          setSent(next);
          props.onChange(next);
        }}
      />
      {repeated && (
        <p className="warning">“{repeated}” is listed twice. Only the first answer is saved.</p>
      )}
    </>
  );
}

function Rows<T extends object>(props: {
  items: T[];
  empty: T;
  fields: Array<[keyof T & string, string]>;
  onChange: (items: T[]) => void;
}) {
  const set = (i: number, key: keyof T, value: string) =>
    props.onChange(props.items.map((it, j) => (j === i ? { ...it, [key]: value } : it)));
  return (
    <div className="rows">
      {props.items.map((item, i) => (
        <div className="row" key={i}>
          {props.fields.map(([key, label]) => (
            <input
              key={key}
              placeholder={label}
              aria-label={label}
              value={String(item[key] ?? '')}
              onChange={(e) => set(i, key, e.target.value)}
            />
          ))}
          <button
            aria-label="Remove row"
            onClick={() => props.onChange(props.items.filter((_, j) => j !== i))}
          >
            ×
          </button>
        </div>
      ))}
      <button onClick={() => props.onChange([...props.items, { ...props.empty }])}>Add</button>
    </div>
  );
}
