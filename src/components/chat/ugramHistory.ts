import type {MyMessage} from '@appManagers/appMessagesManager';
import PopupElement from '@components/popups';
import type {AppManagers} from '@lib/managers';
import {Message} from '@layer';
import {i18n} from '@lib/langPack';
import {appSettings} from '@stores/appSettings';
import {matchesShadowHide} from '@/ugram/features/shadowHide';

type DecorateUgramHistoryBadgeOptions = {
  managers:   AppManagers,
  bubble:     HTMLElement,
  message:    MyMessage,
  timeSpan:   HTMLElement,
  middleware: () => boolean
};

function appendBadge(target: HTMLElement, text: string, className: string) {
  const badge = document.createElement('span');
  badge.classList.add('time-part', className);
  badge.textContent = text;
  target.append(badge);
}

export function decorateUgramHistoryBadge(options: DecorateUgramHistoryBadgeOptions) {
  const {managers, bubble, message, timeSpan, middleware} = options;

  managers.appUgramManager.getMessageHistorySummary(message.peerId, message.mid).then((summary) => {
    if(!middleware() || !(summary.edits || summary.deletions)) {
      return;
    }

    bubble.classList.add('has-ugram-history');

    if(summary.deletions) {
      bubble.classList.add('has-ugram-deletion');
    }

    const text = summary.deletions ? 'deleted' : `edited ${summary.edits}`;
    appendBadge(timeSpan, text, 'time-ugram-history');

    const inner = timeSpan.querySelector<HTMLElement>('.time-inner');
    if(inner) {
      appendBadge(inner, text, 'time-ugram-history');
    }
  }).catch(() => {});
}

export function decorateUgramShadowHide(bubble: HTMLElement, message: MyMessage) {
  const text = message._ === 'message' ? message.message : '';
  bubble.classList.toggle(
    'is-ugram-shadow-hidden',
    !!appSettings.ugram?.filters.enabled && matchesShadowHide(appSettings.ugram.filters.rules, text)
  );
}

function getMessageText(message: Message) {
  if(message._ === 'message') {
    return message.message || `[${message.media?._ ?? 'message'}]`;
  }

  if(message._ === 'messageEmpty') {
    return '[empty message]';
  }

  return `[${message.action?._ ?? 'service message'}]`;
}

class PopupUgramMessageHistory extends PopupElement {
  constructor(
    private ugramManagers: AppManagers,
    private peerId: PeerId,
    private mid: number
  ) {
    super('popup-ugram-message-history', {
      title:           'Ugram.History.Show',
      body:            true,
      scrollable:      true,
      overlayClosable: true,
      closable:        true,
      buttons:         [{langKey: 'OK', isCancel: true}]
    });

    this.render();
  }

  private async render() {
    const records = await this.ugramManagers.appUgramManager.getMessageHistory(this.peerId, this.mid);

    if(!records.length) {
      this.body.append(i18n('Ugram.History.Show'));
      return;
    }

    for(const record of records) {
      const item = document.createElement('div');
      item.classList.add('row', 'no-subtitle');
      item.style.display = 'block';
      item.style.padding = '0.75rem 1rem';

      const title = document.createElement('div');
      title.style.fontWeight = '600';
      title.textContent = `${record.type === 'messageDeletion' ? 'Deleted' : 'Edited'} · ${new Date(record.createdAt).toLocaleString()}`;
      item.append(title);

      const payload = record.payload as {before?: Message, after?: Message, message?: Message};
      const text = document.createElement('div');
      text.style.marginTop = '0.35rem';
      text.style.whiteSpace = 'pre-wrap';
      text.textContent = record.type === 'messageDeletion' ?
        getMessageText(payload.message) :
        `${getMessageText(payload.before)}\n→ ${getMessageText(payload.after)}`;
      item.append(text);
      this.body.append(item);
    }

    this.onContentUpdate();
  }
}

export function showUgramMessageHistoryPopup(options: {
  managers: AppManagers,
  peerId:   PeerId,
  mid:      number
}) {
  PopupElement.createPopup(PopupUgramMessageHistory, options.managers, options.peerId, options.mid).show();
}
