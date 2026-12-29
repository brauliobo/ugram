import AutocompleteHelper from '@components/chat/autocompleteHelper';
import Scrollable from '@components/scrollable';
import Icon from '@components/icon';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import {
  collectChatHistoryHashtags,
  extractComposerHashtags,
  getRecentHashtags,
  matchHashtags,
  normalizeHashtagKey,
  removeRecentHashtag
} from '@components/chat/hashtagsStore';

function resolveQueryCaretPos(fullText, query, caretPos) {
  if(Number.isInteger(caretPos) && caretPos >= 0) {
    return caretPos;
  }
  if(typeof fullText !== 'string' || !fullText.length) {
    return 0;
  }
  if(query && fullText.endsWith(query)) {
    return fullText.length;
  }
  if(query) {
    const idx = fullText.lastIndexOf(query);
    if(idx !== -1) {
      return idx + query.length;
    }
  }
  return fullText.length;
}

export default class HashtagsHelper extends AutocompleteHelper {
  constructor(appendTo, controller, chatInput, options = {}) {
    super({
      appendTo,
      controller,
      listType: 'y',
      onSelect: (target) => {
        this.selectTarget(target);
      }
    });
    this.chatInput = chatInput;
    this.storage = options.storage;
    this.container.classList.add('hashtags-helper');
    this.currentQuery = '';
    this.currentFullText = '';
    this.currentExtraTags = undefined;
    this.currentCaretPos = undefined;
    this.dismissedKeys = new Set();
  }

  init() {
    this.list = document.createElement('div');
    this.list.classList.add('hashtags-helper-list');
    this.container.append(this.list);
    this.scrollable = new Scrollable(this.container);
    this.addEventListener('visible', () => {
      setTimeout(() => {
        if(this.scrollable) {
          this.scrollable.scrollPosition = 0;
        }
      }, 0);
    });
  }

  selectTarget(target) {
    const tag = target?.dataset?.hashtag;
    if(!tag) {
      return;
    }
    this.toggle(true);
    this.chatInput?.insertAtCaret?.(`#${tag} `, undefined, true);
  }

  removeRecent(tag) {
    const key = normalizeHashtagKey(tag);
    if(!key) {
      return;
    }
    this.dismissedKeys.add(key);
    removeRecentHashtag(tag, {storage: this.storage});
    if(this.currentQuery) {
      this.checkQuery(
        this.currentQuery,
        this.currentFullText,
        this.currentExtraTags,
        this.currentCaretPos
      );
    }
  }

  createRow(tag, isRecent) {
    const row = document.createElement('div');
    row.className = 'hashtag-autocomplete-row';
    row.dataset.hashtag = tag;

    const label = document.createElement('span');
    label.className = 'hashtag-autocomplete-label';
    label.textContent = `#${tag}`;
    row.append(label);

    if(isRecent) {
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'hashtag-autocomplete-remove';
      removeBtn.setAttribute('aria-label', `Remove #${tag}`);
      removeBtn.setAttribute('cancel-mouse-down', '');
      removeBtn.append(Icon('close', 'hashtag-autocomplete-remove-icon'));

      removeBtn.addEventListener('mousedown', (e) => {
        cancelEvent(e);
      });
      attachClickEvent(removeBtn, (e) => {
        cancelEvent(e);
        this.removeRecent(tag);
      });

      row.append(removeBtn);
    }

    return row;
  }

  render(matches, recentKeys) {
    if(this.init) {
      if(!matches.length) {
        return;
      }
      this.init();
      this.init = null;
    }

    if(!matches.length) {
      this.toggle(true);
      return;
    }

    this.list.replaceChildren();
    for(const tag of matches) {
      const isRecent = recentKeys.has(normalizeHashtagKey(tag));
      this.list.append(this.createRow(tag, isRecent));
    }
    this.toggle(false);
  }

  checkQuery(query, fullText = '', extraTags, caretPos) {
    // CRITICAL: never trigger on bare `#` — only after at least 1 character following `#`.
    if(typeof query !== 'string' || query.length < 2 || !query.startsWith('#')) {
      this.currentQuery = '';
      this.toggle(true);
      return false;
    }

    const rawBody = query.slice(1);
    const recentTags = getRecentHashtags({storage: this.storage});
    const recentKeys = new Set(recentTags.map(normalizeHashtagKey));
    for(const key of recentKeys) {
      this.dismissedKeys.delete(key);
    }

    const resolvedCaretPos = resolveQueryCaretPos(fullText, query, caretPos);
    const composerTags = fullText ? extractComposerHashtags(fullText, resolvedCaretPos) : [];
    const extraList = Array.isArray(extraTags) ? extraTags : [];
    const historyTags = collectChatHistoryHashtags(this.chatInput?.chat);

    const nonRecentCandidates = [...composerTags, ...extraList, ...historyTags].filter((tag) => {
      const key = normalizeHashtagKey(tag);
      return key && !this.dismissedKeys.has(key);
    });

    const matches = matchHashtags(rawBody, [...recentTags, ...nonRecentCandidates]);
    if(!matches.length) {
      this.currentQuery = '';
      this.toggle(true);
      return false;
    }

    // Hide when the only match is already fully typed (exact accents & spelling) so Enter never stalls.
    if(matches.length === 1 && matches[0].toLowerCase() === rawBody.normalize('NFC').toLowerCase()) {
      this.currentQuery = '';
      this.toggle(true);
      return false;
    }

    this.currentQuery = query;
    this.currentFullText = fullText;
    this.currentExtraTags = extraTags;
    this.currentCaretPos = caretPos;
    this.render(matches, recentKeys);
    return true;
  }

  destroy() {
    this.currentQuery = '';
    this.currentFullText = '';
    this.currentExtraTags = undefined;
    this.currentCaretPos = undefined;
    this.dismissedKeys.clear();
    this.toggle(true, true, true);
    this.container?.remove();
  }
}
