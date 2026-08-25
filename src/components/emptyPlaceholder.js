import wrapLocalSticker from '@components/wrappers/localSticker';

export default async function emptyPlaceholder({middleware, title, description, hide, assetName = 'UtyanSearch', width = 140, height = 140, isFullSize}) {
  const {container, promise} = await wrapLocalSticker({width, height, assetName, middleware, loop: true});
  if(!middleware()) return;
  await promise;
  if(!middleware()) return;
  container.classList.add('selector-empty-placeholder-sticker');
  const element = document.createElement('div');
  element.className = 'selector-empty-placeholder';
  element.classList.toggle('hide', !!hide());
  element.classList.toggle('is-full', !!isFullSize);
  const titleElement = document.createElement('div');
  titleElement.className = 'selector-empty-placeholder-title';
  const titleValue = typeof title === 'function' ? title() : title;
  if(titleValue) titleElement.append(titleValue);
  element.append(container, titleElement);
  const descriptionValue = typeof description === 'function' ? description() : description;
  if(descriptionValue) {
    const descriptionElement = document.createElement('div');
    descriptionElement.className = 'selector-empty-placeholder-description';
    descriptionElement.append(descriptionValue);
    element.append(descriptionElement);
  }
  middleware.onClean?.(() => element.remove());
  return element;
}
