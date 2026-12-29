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

  test('publishes the responsive breakpoints and Sass tokens once', () => {
    expect(RESPONSIVE_BREAKPOINTS.mobileMax).toBe(600);
    expect(RESPONSIVE_BREAKPOINTS.floatingSidebarMax).toBe(680);
    expect(RESPONSIVE_BREAKPOINTS.mobileSm).toBe(480);
    expect(RESPONSIVE_BREAKPOINTS.tabletLg).toBe(1024);
    expect(RESPONSIVE_BREAKPOINTS.heightEsgMin).toBe(570);
    const scss = getResponsiveScssSource();
    expect(scss).toContain('$mobile-max: 600px;');
    expect(scss).toContain('$floating-sidebar-max: 680px;');
    expect(scss).toContain('$mobile-sm: 480px;');
    expect(scss).toContain('$tablet-lg: 1024px;');
    expect(scss).toContain('$container-compact: 320px;');
    expect(scss).toContain('$height-esg-min: 570px;');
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
