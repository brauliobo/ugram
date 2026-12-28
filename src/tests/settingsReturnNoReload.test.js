import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  if(typeof window !== 'undefined' && !window.matchMedia) {
    window.matchMedia = () => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    });
  }
});

describe('Settings -> Chats return without rerender or reload', () => {
  const ugramScss = readFileSync(resolve('src/ugram/scss/ugram.scss'), 'utf8');
  const settingsOpenStart = ugramScss.indexOf('html.is-ugram-ux-swift.is-ugram-settings-open {');
  const settingsOpenEnd = ugramScss.indexOf('@include respond-to(floating-left-sidebar)', settingsOpenStart);
  const settingsOpenBlock = ugramScss.slice(settingsOpenStart, settingsOpenEnd);

  it('keeps #column-center and #column-right laid out with visibility: hidden instead of display: none when Settings is open', () => {
    expect(settingsOpenStart).toBeGreaterThan(-1);
    expect(settingsOpenBlock).toMatch(/#column-center,\s*#column-right\s*\{[^}]*visibility:\s*hidden;[^}]*pointer-events:\s*none;/);
    expect(settingsOpenBlock).not.toMatch(/#column-center,\s*#column-right\s*\{[^}]*display:\s*none/);
  });

  it('overlays #column-left across grid-column: 2 / -1 above #column-center', () => {
    expect(settingsOpenBlock).toMatch(/#column-left\s*\{[^}]*grid-column:\s*2\s*\/\s*-1;[^}]*z-index:\s*5;/);
  });

  it('keeps .item-main mounted at its pinned width and height without display: none when Settings is open', () => {
    const mainRuleMatch = settingsOpenBlock.match(/#column-left\s*>\s*\.sidebar-slider\s*>\s*\.item-main\s*\{([^}]*)\}/);
    expect(mainRuleMatch).not.toBeNull();
    const mainRuleBody = mainRuleMatch[1];

    expect(mainRuleBody).not.toMatch(/display:\s*none/);
    expect(mainRuleBody).toMatch(/display:\s*flex\s*!important;/);
    expect(mainRuleBody).toMatch(/width:\s*var\(--left-column-visual-width\);/);
    expect(mainRuleBody).toMatch(/height:\s*calc\(100%\s*-\s*var\(--ugram-shell-bottom-bar-height\)\);/);
    expect(mainRuleBody).toMatch(/visibility:\s*hidden;/);
    expect(mainRuleBody).toMatch(/pointer-events:\s*none;/);
    expect(mainRuleBody).toMatch(/transform:\s*none\s*!important;/);
  });

  it('does not rewrite root CSS custom properties when updateColumnWidths runs with unchanged geometry', async() => {
    const {default: updateColumnWidths, setOpenTabsLeftSidebar} = await import('@helpers/updateColumnWidths');

    // Warm the cache with an initial call
    updateColumnWidths();

    const setPropertySpy = vi.spyOn(document.documentElement.style, 'setProperty');
    try {
      // Simulates Settings open -> close in expanded desktop mode
      setOpenTabsLeftSidebar(true);
      setOpenTabsLeftSidebar(false);
      updateColumnWidths();

      expect(setPropertySpy).not.toHaveBeenCalled();
    } finally {
      setPropertySpy.mockRestore();
    }
  });
});
