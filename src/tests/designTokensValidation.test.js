import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {
  auditDesignTokens,
  processCssSegment,
  processVueInlineStyles,
  SKIP_FILES
} from '../../scripts/check-design-tokens.mjs';

const ROOT = process.cwd();
const TOKENS_PATH = path.join(ROOT, 'src/scss/components/_tokens.scss');
const COLOR_TOKENS_PATH = path.join(ROOT, 'src/scss/components/_colorTokens.scss');
const VALIDATOR_PATH = path.join(ROOT, 'scripts/check-design-tokens.mjs');
const COLOR_VALIDATOR_PATH = path.join(ROOT, 'scripts/designTokenColors.mjs');

describe('Design System Tokens & Validator', () => {
  it('defines all canonical token scales and semantic border shorthands in _tokens.scss', () => {
    const tokens = fs.readFileSync(TOKENS_PATH, 'utf8');

    // Border widths & semantic border shorthands
    for(const name of [
      '--ds-border-width-hairline',
      '--ds-border-width-thin',
      '--ds-border-width-medium',
      '--ds-border-width-thick',
      '--ds-border-width-heavy',
      '--ds-border',
      '--ds-border-subtle-line',
      '--ds-border-strong-line',
      '--ds-border-transparent',
      '--ds-border-medium-transparent',
      '--ds-border-surface',
      '--ds-border-primary',
      '--ds-border-secondary',
      '--ds-border-divider',
      '--ds-border-input',
      '--ds-border-input-search'
    ]) {
      expect(tokens).toContain(`${name}:`);
    }

    // Fine-grained spacing, container size, duration, tracking, em, and blur scales
    for(const name of [
      '--ds-space-0-25',
      '--ds-space-0-75',
      '--ds-space-1-25',
      '--ds-space-5-5',
      '--ds-space-9',
      '--ds-space-11',
      '--ds-space-15',
      '--ds-size-68',
      '--ds-size-120',
      '--ds-size-420',
      '--ds-size-1280',
      '--ds-size-offscreen',
      '--ds-duration-instant',
      '--ds-duration-xs',
      '--ds-duration-fast',
      '--ds-duration-normal',
      '--ds-duration-md',
      '--ds-duration-slow',
      '--ds-duration-slower',
      '--ds-duration-xl',
      '--ds-duration-2xl',
      '--ds-duration-long',
      '--ds-duration-xlong',
      '--ds-duration-ambient',
      '--ds-duration-ambient-slow',
      '--ds-duration-ambient-long',
      '--ds-tracking-hairline',
      '--ds-tracking-tight',
      '--ds-tracking-subtle',
      '--ds-tracking-snug',
      '--ds-tracking-normal',
      '--ds-tracking-wide',
      '--ds-em-xs',
      '--ds-em-sm',
      '--ds-em-md',
      '--ds-em-lg',
      '--ds-em-1',
      '--ds-em-1-25',
      '--ds-em-1-5',
      '--ds-em-2',
      '--ds-blur-xs',
      '--ds-blur-sm',
      '--ds-blur-md',
      '--ds-blur-lg',
      '--ds-blur-xl',
      '--ds-blur-2xl',
      '--ds-root-font-size'
    ]) {
      expect(tokens).toContain(`${name}:`);
    }

    // Reduced-motion zeroing up to --ds-duration-2xl
    expect(tokens).toMatch(/body\.animation-level-0[\s\S]*--ds-duration-2xl:\s*0ms;/);
    expect(tokens).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*--ds-duration-2xl:\s*0ms;/);
  });

  it('guarantees every --ds-* token emitted by check-design-tokens.mjs and designTokenColors.mjs is defined in _tokens.scss or _colorTokens.scss', () => {
    const tokens = fs.readFileSync(TOKENS_PATH, 'utf8') + '\n' + fs.readFileSync(COLOR_TOKENS_PATH, 'utf8');
    const validator = fs.readFileSync(VALIDATOR_PATH, 'utf8') + '\n' + fs.readFileSync(COLOR_VALIDATOR_PATH, 'utf8');
    const defined = new Set([...tokens.matchAll(/(--ds-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
    const referenced = new Set([...validator.matchAll(/var\((--ds-[a-z0-9-]+)\)/g)].map((m) => m[1]));

    const missing = [...referenced].filter((name) => !defined.has(name));
    expect(missing).toEqual([]);
  });

  it('replaces semantic border shorthands and falls back to border-width tokens', () => {
    const input = [
      '.card {',
      '  min-height: 3rem;',
      '  border: 1px solid var(--border-color);',
      '  border-top: 1px solid transparent !important;',
      '  border-bottom: 2px solid var(--surface-color);',
      '  border-left: 1px solid rgba(0, 0, 0, .1);',
      '  outline: 2px solid var(--primary-color);',
      '}'
    ].join('\n');

    const {nextCss} = processCssSegment(input, {fix: true});
    expect(nextCss).toContain('min-height: var(--ds-space-12);');
    expect(nextCss).toContain('border: var(--ds-border);');
    expect(nextCss).toContain('border-top: var(--ds-border-transparent) !important;');
    expect(nextCss).toContain('border-bottom: var(--ds-border-surface);');
    expect(nextCss).toContain('border-left: var(--ds-border-width-hairline) solid var(--ds-black-10);');
    expect(nextCss).toContain('outline: var(--ds-border-width-medium) solid var(--primary-color);');
    expect(processCssSegment(nextCss, {fix: false}).violations).toEqual([]);
  });

  it('tokenizes durations, blur, tracking, em, negative lengths, calc() deltas, and html root font-size', () => {
    const input = [
      'html { font-size: 16px; }',
      '.panel {',
      '  width: 420px;',
      '  margin-top: -8px;',
      '  transform: translateY(-4px);',
      '  box-shadow: 0 -2px 8px rgba(0, 0, 0, .12);',
      '  backdrop-filter: blur(24px);',
      '  letter-spacing: 0.02em;',
      '  transition: opacity .2s ease, transform 150ms linear;',
      '  line-height: calc(var(--font-size) + 5px);',
      '  min-width: 1em;',
      '}'
    ].join('\n');

    const {nextCss} = processCssSegment(input, {fix: true});
    expect(nextCss).toContain('font-size: var(--ds-root-font-size);');
    expect(nextCss).toContain('width: var(--ds-size-420);');
    expect(nextCss).toContain('margin-top: calc(var(--ds-space-2) * -1);');
    expect(nextCss).toContain('transform: translateY(calc(var(--ds-space-1) * -1));');
    expect(nextCss).toContain('box-shadow: 0 calc(var(--ds-space-0-5) * -1) var(--ds-space-2) var(--ds-black-12);');
    expect(nextCss).toContain('backdrop-filter: blur(var(--ds-blur-xl));');
    expect(nextCss).toContain('letter-spacing: var(--ds-tracking-normal);');
    expect(nextCss).toContain('transition: opacity var(--ds-duration-md) ease, transform var(--ds-duration-normal) linear;');
    expect(nextCss).toContain('line-height: calc(var(--font-size) + var(--ds-space-1-25));');
    expect(nextCss).toContain('min-width: var(--ds-em-1);');
    expect(processCssSegment(nextCss, {fix: false}).violations).toEqual([]);
  });

  it('preserves @media, @container, @supports, @property, Sass $vars, interpolation, comments, url(), and zero units', () => {
    const input = [
      '$margin: 8px;',
      '@property --offset { syntax: "<length>"; inherits: true; initial-value: -100px; }',
      '@media (max-width: 600px) {',
      '  @container (min-width: 320px) {',
      '    .box {',
      '      // comment 16px',
      '      /* block 24px */',
      '      margin-left: math.div($margin, 2) + 1px;',
      '      --safe: #{"min(16px, env(safe-area-inset-right))"};',
      '      background: url("data:image/svg+xml,<svg width=16px></svg>");',
      '      padding: 0px;',
      '      transition-duration: 0s;',
      '      grid-template-columns: 1fr 2fr;',
      '    }',
      '  }',
      '}'
    ].join('\n');

    const check = processCssSegment(input, {fix: false});
    expect(check.violations).toEqual([]);
    const {nextCss} = processCssSegment(input, {fix: true});
    expect(nextCss).toBe(input);
  });

  it('catches and fixes static inline styles in Vue templates without touching dynamic :style bindings', () => {
    const template = [
      'div(style="padding-top: 1rem")',
      'div(style="height: 1.125rem; --sticker-size: 120px")',
      'div(:style="{width: size + \'px\'}")'
    ].join('\n');

    const check = processVueInlineStyles(template, {fix: false});
    expect(check.violations.length).toBe(3);

    const {nextTemplate} = processVueInlineStyles(template, {fix: true});
    expect(nextTemplate).toContain('style="padding-top: var(--ds-space-4)"');
    expect(nextTemplate).toContain('style="height: var(--ds-space-4-5); --sticker-size: var(--ds-size-120)"');
    expect(nextTemplate).toContain(':style="{width: size + \'px\'}"');
    expect(processVueInlineStyles(nextTemplate, {fix: false}).violations).toEqual([]);
  });

  it('tokenizes raw hex, white/black keywords, rgb/rgba, hsl/hsla, and preserves @property, url(), and non-color keywords', () => {
    const input = [
      '@property --pc-c1 { syntax: "<color>"; inherits: false; initial-value: #0976E3; }',
      '.card {',
      '  color: #fff;',
      '  background: var(--surface-color, #1f2937);',
      '  border-color: rgba(255, 255, 255, 0.14);',
      '  box-shadow: 0 0 0 rgba(0, 0, 0, 0);',
      '  fill: white;',
      '  stroke: black;',
      '  outline-color: rgba(#fff, 0.5);',
      '  background-color: rgba(0, 0, 0, var(--opacity));',
      '  white-space: nowrap;',
      '  background-image: url("data:image/svg+xml,<svg fill=\'#fff\'></svg>");',
      '}'
    ].join('\n');

    const {nextCss} = processCssSegment(input, {fix: true});
    expect(nextCss).toContain('initial-value: #0976E3;');
    expect(nextCss).toContain('color: var(--ds-color-white);');
    expect(nextCss).toContain('background: var(--surface-color, var(--ds-viewer-surface-panel));');
    expect(nextCss).toContain('border-color: var(--ds-white-14);');
    expect(nextCss).toContain('box-shadow: 0 0 0 transparent;');
    expect(nextCss).toContain('fill: var(--ds-color-white);');
    expect(nextCss).toContain('stroke: var(--ds-color-black);');
    expect(nextCss).toContain('outline-color: var(--ds-white-50);');
    expect(nextCss).toContain('background-color: rgba(var(--ds-color-black-rgb), var(--opacity));');
    expect(nextCss).toContain('white-space: nowrap;');
    expect(nextCss).toContain('url("data:image/svg+xml,<svg fill=\'#fff\'></svg>")');
    expect(processCssSegment(nextCss, {fix: false}).violations).toEqual([]);
  });

  it('only skips the 6 canonical compile-time / token-definition SCSS files', () => {
    expect([...SKIP_FILES].sort()).toEqual([
      'src/scss/base/_variables.scss',
      'src/scss/components/_colorTokens.scss',
      'src/scss/components/_tokens.scss',
      'src/scss/mixins/_respondTo.scss',
      'src/scss/partials/_chatVariables.scss',
      'src/scss/variables.scss'
    ]);
  });

  it('reports zero design-token violations across all audited SCSS, CSS, and Vue files', () => {
    const report = auditDesignTokens({
      rootDir: ROOT,
      fix: false,
      scopeDirs: ['src/vue', 'src/components', 'src/ugram', 'src/scss', 'src/pages', 'src/lib/tchart']
    });
    expect(report.scannedFiles).toBeGreaterThan(600);
    expect(report.totalViolations).toBe(0);
    expect(report.perFile).toEqual([]);
  });
});
