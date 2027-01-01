import Icon from '@components/icon';
import ripple from '@components/ripple';
import {i18n} from '@lib/langPack';
import backend from '@backend';

export function createNoForwardsRequestContent(peerTitle) {
  const fragment = document.createDocumentFragment();
  const title = document.createElement('span');
  title.className = 'empty-bubble-placeholder-line empty-bubble-placeholder-title center';
  title.append(i18n(`EnableSharingRequested${peerTitle ? '' : '.You'}`, [peerTitle]));
  const list = document.createElement('div');
  list.className = 'empty-bubble-placeholder-line empty-bubble-placeholder-list';
  for(const key of [
    'EnableSharingRequestedList1',
    'EnableSharingRequestedList2',
    'EnableSharingRequestedList3'
  ]) {
    const item = document.createElement('span');
    item.className = 'empty-bubble-placeholder-list-item';
    item.append(Icon('check', 'empty-bubble-placeholder-list-check'), i18n(key));
    list.append(item);
  }
  fragment.append(title, list);
  return fragment;
}

export function createNoForwardsRequestReplyMarkup(options) {
  const container = document.createElement('div');
  container.className = 'reply-markup';
  const row = document.createElement('div');
  row.className = 'reply-markup-row';
  const createButton = (accept, icon, key, edgeClass) => {
    const button = document.createElement('button');
    button.className = `reply-markup-button ${edgeClass}`;
    button.type = 'button';
    ripple(button);
    const text = document.createElement('span');
    text.className = 'reply-markup-button-text reply-markup-suggested-action';
    text.append(Icon(icon), i18n(key));
    button.append(text);
    const onClick = () => {
      backend.profile.setNoForwards({
        peerId: options.message.peerId,
        enabled: !accept,
        requestMessageId: backend.model.message.id(options.message)
      });
    };
    button.addEventListener('click', onClick);
    options.middleware.onClean(() => button.removeEventListener('click', onClick));
    return button;
  };
  row.append(
    createButton(false, 'crossround_filled', 'EnableSharing.Reject', 'is-first'),
    createButton(true, 'checkround_filled', 'EnableSharing.Accept', 'is-last')
  );
  container.append(row);
  return container;
}
