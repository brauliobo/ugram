import {renderImageFromUrlPromise} from '@helpers/dom/renderImageFromUrl';
import readBlobAsText from '@helpers/blob/readBlobAsText';

export function parseStoryboardText(text) {
  const lines = text.split('\n');
  lines.shift();
  const frameWidth = +lines.shift().split('=').pop();
  const frameHeight = +lines.shift().split('=').pop();
  if(!lines.at(-1)?.trim()) lines.pop();
  const frames = lines.map((line) => {
    const [time, left, top] = line.split(',').map(Number);
    return {time, left, top};
  });
  return {frameWidth, frameHeight, frames};
}

export async function loadMediaViewerStoryboard({imageUrl, mapFile, middleware}) {
  if(!imageUrl || !mapFile || !middleware()) return;
  try {
    const image = new Image();
    await renderImageFromUrlPromise(image, imageUrl, false);
    const text = await readBlobAsText(mapFile);
    return {image, ...parseStoryboardText(text)};
  } catch {
    return;
  }
}
