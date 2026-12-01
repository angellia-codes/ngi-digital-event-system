import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const css = read('../../src/styles/mc.css');
const page = read('../../src/app/station/mc/page.tsx');

describe('mc.css bottom tab bar', () => {
  it('has one grid column per tab, so the bar stays on one row', () => {
    const tabs = /const TABS[^=]*=\s*\[([\s\S]*?)\];/.exec(page)?.[1] ?? '';
    const count = [...tabs.matchAll(/\bid:\s*'/g)].length;
    expect(count).toBeGreaterThanOrEqual(5);
    const rule = /\.mc-tabs\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    const cols = /grid-template-columns:\s*repeat\(\s*(\d+)\s*,/.exec(rule)?.[1];
    expect(Number(cols)).toBe(count);
  });
  it('keeps the tab labels small enough for 360 px / 5 columns', () => {
    const item = /\.mc-tabs__item\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(Number(/font-size:\s*(\d+)px/.exec(item)?.[1])).toBeLessThanOrEqual(12);
    expect(/min-width:\s*0/.test(item)).toBe(true);
  });
});
