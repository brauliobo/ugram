import {expect, test} from './authenticatedFixtures';

test('keeps the macOS shell panes and conversation chrome connected', async({authenticatedPage: page, runtimeErrors}) => {
  await expect(page.locator('#page-chats')).toBeVisible();

  const topbar = page.locator('#column-center .topbar:visible').first();
  if(!(await topbar.count())) {
    test.skip(true, 'The authorized account did not open a chat with a visible conversation toolbar');
  }

  const shell = await page.evaluate(() => {
    const root = document.documentElement;
    const topbar = document.querySelector<HTMLElement>('#column-center .topbar:not(.hide)');
    const composer = document.querySelector<HTMLElement>('#column-center .chat-input-main');
    const folders = document.querySelector<HTMLElement>('#folders-sidebar');
    const style = (element: HTMLElement | null) => element ? getComputedStyle(element) : undefined;

    return {
      preset: root.dataset.ugramUxPreset,
      detailChromeWidth: getComputedStyle(root).getPropertyValue('--detail-chrome-width').trim(),
      messageReadingWidth: getComputedStyle(root).getPropertyValue('--message-reading-width').trim(),
      topbar: topbar && {
        borderRadius: style(topbar)?.borderRadius,
        boxShadow: style(topbar)?.boxShadow,
        width: style(topbar)?.width
      },
      composer: composer && {
        borderRadius: style(composer)?.borderRadius,
        width: style(composer)?.width
      },
      folders: folders && {
        borderRadius: style(folders)?.borderRadius,
        backgroundImage: style(folders)?.backgroundImage
      }
    };
  });

  expect(shell.preset).toBe('swift');
  expect(shell.detailChromeWidth).toMatch(/px$/);
  expect(shell.messageReadingWidth).toMatch(/px$/);
  expect(shell.topbar?.borderRadius).toBe('0px');
  expect(shell.topbar?.boxShadow).toBe('none');
  expect(shell.composer?.width).toBe(shell.detailChromeWidth);

  if(shell.folders) {
    expect(shell.folders.borderRadius).toBe('0px');
    expect(shell.folders.backgroundImage).toBe('none');
  }

  expect(runtimeErrors).toEqual([]);
});
