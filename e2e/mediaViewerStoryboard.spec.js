import {expect, test} from './fixtures';

test('parses generic media viewer storyboard previews in the browser', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  const result = await page.evaluate(async() => {
    const {parseStoryboardText} = await import('/src/components/mediaViewer/storyboard.js');
    return parseStoryboardText('preview.jpg\nwidth=160\nheight=90\n0,0,0\n2,160,0\n');
  });
  expect(result).toEqual({
    frameWidth: 160,
    frameHeight: 90,
    frames: [{time: 0, left: 0, top: 0}, {time: 2, left: 160, top: 0}]
  });
  expect(runtimeErrors).toEqual([]);
});
