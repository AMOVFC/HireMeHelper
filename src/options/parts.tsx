import type { ReactNode } from 'react';

export function Section(props: { title: string; id?: string; children: ReactNode }) {
  const { title, id, children } = props;
  return (
    <section id={id}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
