import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/styles/stage.css', 'utf8');
const rule = (selector: string) => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...css.matchAll(new RegExp(`(?:^|\\n)${esc}\\s*\\{([^}]*)\\}`, 'g'))].map((m) => m[1]);
};
const zIndex = (selector: string) => Number(/z-index:\s*(\d+)/.exec(rule(selector)[0] ?? '')?.[1] ?? NaN);

describe('stage.css', () => {
  it('shows the controls when the pointer moves (stage--active)', () => {
    expect(rule('.stage--active .stage__controls')).toEqual([' opacity: 1; ']);
  });
  it('has one video rule and no merge leftovers', () => {
    expect(rule('.stage__video')).toHaveLength(1);
    expect(css).not.toMatch(/\.stage--active\s*\/\*/);
  });
  it('puts the award layer above the board and the video, with controls and notice above it', () => {
    const award = rule('.stage__award')[0];
    expect(award).toMatch(/position: fixed/);
    expect(award).toMatch(/background: #000/);
    expect(rule('.stage__award-img')[0]).toMatch(/object-fit: contain/);
    expect(zIndex('.stage__award')).toBeGreaterThan(0);
    expect(zIndex('.stage__controls')).toBeGreaterThan(zIndex('.stage__award'));
    expect(zIndex('.stage__notice')).toBeGreaterThan(zIndex('.stage__award'));
  });
});
