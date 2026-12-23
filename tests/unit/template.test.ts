import { expect, it } from 'vitest';
import { adapters } from '@/adapters/registry';
import { template } from '@/adapters/template';
import { emptyProfile } from '@/core/profile';

/** Copy this file with the template. For a real system, load a saved form from tests/fixtures. */
it('fills what it knows, reports the rest, and is not registered', async () => {
  document.body.innerHTML = `
    <label for="first_name">Given name</label><input id="first_name">
    <label for="mail">Email</label><input id="mail" type="email">
    <label for="why">Why us?</label><textarea id="why" required></textarea>`;
  const profile = emptyProfile();
  profile.contact.firstName = 'Ada';
  profile.contact.email = 'ada@example.com';

  const result = await template.fill(document, profile, { settleMs: 5 });
  expect(document.querySelector<HTMLInputElement>('#first_name')!.value).toBe('Ada');
  expect(document.querySelector<HTMLInputElement>('#mail')!.value).toBe('ada@example.com');
  expect(result.filled).toBe(2);
  expect(result.unfilled.map((f) => f.label)).toEqual(['Why us?']);
  expect(template.detect(new URL('https://jobs.example.com.evil.test/'), document)).toBe(false);
  expect(adapters).not.toContain(template);
});
