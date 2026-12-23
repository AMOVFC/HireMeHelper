import { beforeEach, describe, expect, it } from 'vitest';
import { bestOption } from '@/core/answers';
import { selectComboboxOption } from '@/core/dom';
import { DECLINE } from '@/core/profile';

describe('bestOption', () => {
  const eeo = ['Male', 'Female', "I don't wish to answer"];
  it('maps decline to the form’s own wording', () => {
    expect(bestOption(DECLINE, eeo)).toBe(2);
    expect(bestOption(DECLINE, ['Yes', 'No', 'Decline To Self Identify'])).toBe(2);
  });
  it('prefers exact, then prefix matches', () => {
    expect(
      bestOption('United States', ['United States Minor Outlying Islands', 'United States']),
    ).toBe(1);
    expect(bestOption('New York', ['New York, New York, United States'])).toBe(0);
  });
  it('does not match short answers by substring', () => {
    expect(bestOption('No', ['Not sure', 'No'])).toBe(1);
    expect(bestOption('No', ['Not sure'])).toBe(-1);
  });
});

/**
 * A stand-in for Greenhouse's react-select, as observed live: the menu opens only on
 * key-up (after ArrowDown or typing) with the first option focused, Enter picks the
 * focused option, and clicking an option picks it. With `ignoreKeys`, Enter does nothing
 * (to exercise the click fallback).
 */
function fakeSelect(id: string, options: string[], { ignoreKeys = false } = {}) {
  document.body.innerHTML = `<input id="${id}" role="combobox"><div id="menu"></div>`;
  const input = document.getElementById(id) as HTMLInputElement;
  const menu = document.getElementById('menu')!;
  let chosen: string | null = null;
  let visible: string[] = [];
  let focused = 0;
  const close = () => {
    menu.innerHTML = '';
    visible = [];
  };
  const pick = (o: string) => {
    chosen = o;
    close();
  };
  const render = (filter: string) => {
    close();
    focused = 0;
    visible = options.filter((o) => o.toLowerCase().includes(filter.toLowerCase()));
    visible.forEach((o, i) => {
      const el = document.createElement('div');
      el.id = `react-select-${id}-option-${i}`;
      el.textContent = o;
      el.addEventListener('click', () => pick(o));
      menu.append(el);
    });
  };
  input.addEventListener('keyup', (e) => {
    if (visible.length > 0) return;
    if (e.key === 'ArrowDown') setTimeout(() => render(''), 10);
    else if (input.value) setTimeout(() => render(input.value), 10);
  });
  input.addEventListener('keydown', (e) => {
    const current = visible[focused];
    if (!ignoreKeys && e.key === 'Enter' && current) pick(current);
  });
  return { input, chosen: () => chosen };
}

describe('selectComboboxOption', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('opens the menu on key-up and clicks the decline option', async () => {
    const s = fakeSelect('gender', ['Male', 'Female', 'Decline To Self Identify']);
    const ok = await selectComboboxOption(s.input, DECLINE, {
      typeToSearch: false,
      timeoutMs: 500,
    });
    expect(ok).toBe(true);
    expect(s.chosen()).toBe('Decline To Self Identify');
  });

  it('types to search, then presses Enter on the first match', async () => {
    const s = fakeSelect('country', ['Canada', 'United Kingdom', 'United States']);
    const ok = await selectComboboxOption(s.input, 'United States', {
      typeToSearch: true,
      timeoutMs: 500,
    });
    expect(ok).toBe(true);
    expect(s.chosen()).toBe('United States');
  });

  it('falls back to clicking when Enter does not register', async () => {
    const s = fakeSelect('q', ['Yes', 'No'], { ignoreKeys: true });
    const ok = await selectComboboxOption(s.input, 'Yes', { typeToSearch: false, timeoutMs: 500 });
    expect(ok).toBe(true);
    expect(s.chosen()).toBe('Yes');
  });

  it('gives up when no option fits', async () => {
    const s = fakeSelect('q', ['Maybe']);
    const ok = await selectComboboxOption(s.input, 'Yes', { typeToSearch: false, timeoutMs: 500 });
    expect(ok).toBe(false);
    expect(s.chosen()).toBeNull();
  });
});

describe('a dropdown the page swaps out when touched', () => {
  it('follows the new copy', async () => {
    document.body.innerHTML = '<div id="box"><input id="d" role="combobox"></div>';
    const old = document.getElementById('d') as HTMLInputElement;
    let picked = '';
    old.addEventListener('focus', () => {
      document.getElementById('box')!.innerHTML = '<input id="d" role="combobox"><ul></ul>';
      document.getElementById('d')!.addEventListener('keyup', () => {
        if (picked || document.querySelector('li')) return;
        document.querySelector('ul')!.innerHTML = '<li id="react-select-d-option-0">BS</li>';
        document.querySelector('li')!.addEventListener('click', (e) => {
          picked = 'BS';
          (e.target as HTMLElement).remove();
        });
      });
    });
    const ok = await selectComboboxOption(old, 'BS', { typeToSearch: true, timeoutMs: 300 });
    expect([ok, picked]).toEqual([true, 'BS']);
  });
});
