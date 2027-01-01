import {renderImageFromUrlPromise} from '@helpers/dom/renderImageFromUrl';
import clearMediaElementSource from '@helpers/dom/clearMediaElementSource';
import scaleMediaElement from '@helpers/canvas/scaleMediaElement';
import {MediaSize} from '@helpers/mediaSize';
import requestFile from '@helpers/files/requestFile';
import {ObjectURLScope} from '@helpers/objectUrl';

export default async function requestWallpaperFile() {
  const file = await requestFile('image/x-png,image/png,image/jpeg');
  if(!file || file.type === 'image/jpeg') return file;
  const img = document.createElement('img');
  const urls = new ObjectURLScope();
  try {
    await renderImageFromUrlPromise(img, urls.create(file), false);
    const mimeType = 'image/jpeg';
    const size = new MediaSize(img.naturalWidth, img.naturalHeight);
    const {blob} = await scaleMediaElement({media: img, size, mimeType});
    return new File([blob], file.name.replace(/\.png$/i, '.jpg'), {type: mimeType});
  } finally {
    clearMediaElementSource(img);
    urls.dispose();
  }
}
