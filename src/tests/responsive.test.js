import * as sass from 'sass';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {getResponsiveScssSource, getResponsiveScreen, RESPONSIVE_BREAKPOINTS} from '@config/responsive';
import responsiveSassImporter from '../../scripts/responsive-sass-importer.mjs';

describe('responsive breakpoint ownership', () => {
  test('classifies both sides of every shared boundary', () => {
    expect([599, 600, 601, 680, 681].map(getResponsiveScreen)).toEqual([
      'mobile',
      'mobile',
      'tablet',
      'tablet',
      'desktop'
    ]);
  });

  test('publishes the mobile and floating-sidebar limits once', () => {
    expect(RESPONSIVE_BREAKPOINTS).toEqual({
      mobileMax: 600,
      floatingSidebarMax: 680
    });
    expect(getResponsiveScssSource()).toBe([
      '$mobile-max: 600px;',
      '$floating-sidebar-max: 680px;'
    ].join('\n'));
  });

  test('makes the shared limits available to Sass media queries', async() => {
    const result = await sass.compileStringAsync(`
      @use "responsive-breakpoints" as responsive;
      .mobile { width: responsive.$mobile-max; }
      .floating { width: responsive.$floating-sidebar-max; }
    `, {importers: [responsiveSassImporter]});

    expect(result.css).toContain('width: 600px');
    expect(result.css).toContain('width: 680px');
  });

  test('keeps Sass consumers free of independently-owned breakpoint values', async() => {
    const variablesPath = resolve(process.cwd(), 'src/scss/variables.scss');
    const variablesSource = readFileSync(variablesPath, 'utf8');

    expect(variablesSource).not.toMatch(/\b(?:600|680|925)px/);
    await expect(sass.compileAsync(variablesPath, {
      importers: [responsiveSassImporter]
    })).resolves.toBeDefined();
  });
});
