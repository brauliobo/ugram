import {readFileSync} from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

const ROOT = path.resolve(__dirname, '../..');
const readRepoFile = (relPath) => readFileSync(path.join(ROOT, relPath), 'utf8');

const stripScssComments = (source) => source
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\/\/[^\n]*/g, '');

const REQUIRED_TOKENS = [
  // Spacing scale
  '--ds-space-1',
  '--ds-space-2',
  '--ds-space-3',
  '--ds-space-4',
  '--ds-space-5',
  '--ds-space-6',
  '--ds-space-7',
  '--ds-space-8',
  // Border radii
  '--ds-radius-xs',
  '--ds-radius-sm',
  '--ds-radius-md',
  '--ds-radius-lg',
  '--ds-radius-pill',
  // Typography scale & weights
  '--ds-font-sans',
  '--ds-font-mono',
  '--ds-text-xs',
  '--ds-text-sm',
  '--ds-text-base',
  '--ds-text-md',
  '--ds-text-lg',
  '--ds-text-xl',
  '--ds-text-2xl',
  '--ds-leading-tight',
  '--ds-leading-snug',
  '--ds-leading-normal',
  '--ds-leading-relaxed',
  '--ds-weight-regular',
  '--ds-weight-medium',
  '--ds-weight-semibold',
  '--ds-weight-bold',
  // Semantic colors & brand accents
  '--ds-accent-telegram',
  '--ds-accent-x',
  '--ds-accent-whatsapp',
  '--ds-accent-reddit',
  '--ds-danger',
  '--ds-border-subtle',
  '--ds-border-strong',
  '--ds-surface-elevated',
  '--ds-shadow-sm',
  '--ds-shadow-md',
  '--ds-shadow-lg',
  // Shell chrome heights & control sizes
  '--ds-topbar-height',
  '--ds-bar-height',
  '--ds-control-sm',
  '--ds-control-md',
  '--ds-control-lg'
];

describe('design system tokens & chatlist hygiene', () => {
  it('defines all canonical --ds-* tokens in _tokens.scss and imports them in style.scss', () => {
    const tokensCss = stripScssComments(readRepoFile('src/scss/components/_tokens.scss'));
    const styleCss = stripScssComments(readRepoFile('src/scss/style.scss'));

    expect(styleCss).toMatch(/@use\s+"components\/tokens";/);
    expect(styleCss.indexOf('@use "components/tokens";'))
      .toBeLessThan(styleCss.indexOf('@use "components/typography";'));

    for(const token of REQUIRED_TOKENS) {
      expect(tokensCss, `missing required token ${token}`).toMatch(new RegExp(`${token}\\s*:`));
    }
  });

  it('enforces zero raw hex colors, font-family literals, or un-tokenized spacing/radii/font-sizes in multimodal.scss', () => {
    const css = stripScssComments(readRepoFile('src/ugram/scss/multimodal.scss'));

    // Zero raw #hex colors (3, 4, 6, or 8 hex digits)
    const hexMatches = css.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
    expect(hexMatches, `raw hex colors found: ${hexMatches.join(', ')}`).toEqual([]);

    // Zero raw rgba()/rgb() color literals
    const rgbaMatches = css.match(/\brgba?\s*\(/gi) || [];
    expect(rgbaMatches, `raw rgb/rgba colors found: ${rgbaMatches.join(', ')}`).toEqual([]);

    // Zero hardcoded font-family declarations
    const fontFamilyMatches = css.match(/\bfont-family\s*:/gi) || [];
    expect(fontFamilyMatches, 'hardcoded font-family declarations found').toEqual([]);

    // Zero un-tokenized font-size or border-radius literals
    const propRegex = /\b(font-size|border-radius|padding(?:-[a-z]+)?|margin(?:-[a-z-]+)?|gap)\s*:\s*([^;]+);/gi;
    const violations = [];
    for(const match of css.matchAll(propRegex)) {
      const [, prop, rawValue] = match;
      const value = rawValue.trim();
      if(/\b\d+(?:\.\d+)?(?:px|rem|em)\b/i.test(value)) {
        violations.push(`${prop}: ${value}`);
      }
    }
    expect(violations, `un-tokenized literals found: ${violations.join(' | ')}`).toEqual([]);
  });

  it('keeps unread count badge on the subtitle row below the timestamp and calibrates chatlist typography', () => {
    const dialogsJs = readFileOrBundle('src/lib/appDialogsManager.js');
    const chatlistCss = stripScssComments(readRepoFile('src/scss/partials/_chatlist.scss'));

    const createUnreadMatch = dialogsJs.match(/createUnreadBadge\s*\(\)\s*\{[\s\S]*?\n\s*\}/);
    const createBadgeElMatch = dialogsJs.match(/function createBadgeEl\s*\([^)]*\)\s*\{[\s\S]*?\n\}/);
    expect(createUnreadMatch).toBeTruthy();
    expect(createBadgeElMatch).toBeTruthy();
    expect(createBadgeElMatch[0]).toContain('parent.append(badge)');
    expect(createUnreadMatch[0]).toContain('this.dom.subtitleEl');
    expect(createUnreadMatch[0]).not.toContain('this.titleRow.insertBefore');

    expect(chatlistCss).not.toMatch(/\.dialog-title\s+\.dialog-subtitle-badge-unread/);
    expect(chatlistCss).toMatch(/--row-title-size:\s*var\(--ds-text-md\)/);
    expect(chatlistCss).toMatch(/--row-subtitle-size:\s*var\(--ds-text-base\)/);
    expect(chatlistCss).toMatch(/font-variant-numeric:\s*tabular-nums/);
  });

  it('prevents ugram.scss from overriding canonical --type-* tokens and preserves topbar/pinned-message layout guards', () => {
    const ugramCss = stripScssComments(readRepoFile('src/ugram/scss/ugram.scss'));
    expect(ugramCss).not.toMatch(/--type-(?:caption|secondary|body|row-title|composer|topbar)-size\s*:/);

    const topbarCss = stripScssComments(readRepoFile('src/scss/partials/_chatTopbar.scss'));
    expect(topbarCss).not.toMatch(/&-button\s*\{[^}]*\bpadding\s*:\s*0\s*;/);

    const pinnedJs = readRepoFile('src/components/chat/pinnedMessage.js');
    expect(pinnedJs).toContain("TopbarPlate.Body({modifier: 'message'");
    expect(pinnedJs).toContain("TopbarPlate.Content({modifier: 'message'})");
    expect(pinnedJs).toContain("TopbarPlate.Title({modifier: 'message'})");
    expect(pinnedJs).toContain("TopbarPlate.Subtitle({modifier: 'message'})");
  });
});
