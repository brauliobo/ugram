import {describe, expect, it} from 'vitest';
import {Sparkles} from './sparkles';

describe('Sparkles', () => {
  it('renders a fixed progress count without a framework root', () => {
    const element = Sparkles({count: 4, mode: 'progress'});

    expect(element.classList.contains('sparkles-container')).toBe(true);
    expect(element.querySelectorAll('svg')).toHaveLength(4);
    expect(element.querySelector('use').getAttribute('href')).toBe('#star-sparkle');
  });

  it('renders button sparkles as text when requested', () => {
    const element = Sparkles({isDiv: true, mode: 'button'});

    expect(element.children.length).toBeGreaterThan(0);
    expect(element.firstElementChild.textContent).toBe('✦');
  });
});
