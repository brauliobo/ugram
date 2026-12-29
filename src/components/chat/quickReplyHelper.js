import rootScope from '@lib/rootScope';
import {
  getQuickReplyPreviewText,
  normalizeQuickRepliesResult
} from '@components/vueTabs/business/businessModel';

/**
 * Extracts a slash-command quick reply prefix from composer text.
 * Matches strings starting with `/` and containing no whitespace (e.g. `/` -> `''`, `/hi` -> `'hi'`).
 * Returns `null` when the text is not a quick-reply slash query.
 */
export function extractQuickReplyPrefix(text) {
  if(typeof text !== 'string') {
    return null;
  }
  const trimmedStart = text.trimStart();
  if(!trimmedStart.startsWith('/')) {
    return null;
  }
  if(/\s/.test(trimmedStart)) {
    return null;
  }
  return trimmedStart.slice(1);
}

/**
 * Returns true only for private user peers (positive numeric peerId or object with `isUser()`).
 */
export function isPrivateUserPeer(peerId) {
  if(peerId === undefined || peerId === null) {
    return false;
  }
  if(typeof peerId === 'object' && typeof peerId.isUser === 'function') {
    return Boolean(peerId.isUser());
  }
  const numeric = Number(peerId);
  return Number.isFinite(numeric) && numeric > 0;
}

/**
 * Filters quick replies whose shortcut name starts with `prefix` (case-insensitive).
 */
export function filterQuickReplies(replies, prefix = '') {
  if(!Array.isArray(replies) || !replies.length) {
    return [];
  }
  const needle = String(prefix || '').trim().replace(/^\/+/, '').toLowerCase();
  if(!needle) {
    return replies.slice();
  }
  return replies.filter((reply) => {
    const shortcut = String(reply?.shortcut || '').replace(/^\/+/, '').toLowerCase();
    return shortcut.startsWith(needle);
  });
}

function normalizeOptions(firstArg, controller, chatInput, managers) {
  if(firstArg && typeof firstArg === 'object' && !(firstArg instanceof Element)) {
    return firstArg;
  }
  return {
    appendTo: firstArg,
    controller,
    chatInput,
    managers
  };
}

/**
 * Self-contained `/` quick-reply autocomplete & send helper for private chats.
 * Can be wired into `ChatInput` with a 3-line hook:
 *   const quickReplyHelper = new QuickReplyHelper({appendTo, managers, onSent: () => chatInput.clearInput()});
 *   await quickReplyHelper.checkQuery(text, peerId);
 */
export class QuickReplyHelper {
  constructor(firstArg, controller, chatInput, managers) {
    const options = normalizeOptions(firstArg, controller, chatInput, managers);
    this.appendTo = options.appendTo || null;
    this.controller = options.controller || null;
    this.chatInput = options.chatInput || null;
    this.managers = options.managers || rootScope.managers;
    this.onSelect = options.onSelect || null;
    this.onSent = options.onSent || null;
    this.eventSource = options.eventSource || rootScope;

    this.cachedReplies = null;
    this.messagesById = new Map();
    this.matches = [];
    this.activePeerId = null;
    this.hidden = true;
    this.container = null;
    this.list = null;

    if(this.appendTo && typeof document !== 'undefined') {
      this.container = document.createElement('div');
      this.container.className = 'autocomplete-helper quick-reply-helper z-depth-1';
      this.container.dataset.testid = 'quick-reply-helper';
      this.container.hidden = true;
      this.list = document.createElement('div');
      this.list.className = 'quick-reply-helper-list';
      this.container.append(this.list);
      this.appendTo.append(this.container);
    }

    this.handleQuickRepliesUpdate = (replies) => {
      if(Array.isArray(replies)) {
        this.cachedReplies = replies.slice();
      } else {
        this.cachedReplies = null;
      }
    };
    this.handleQuickRepliesInvalidated = () => {
      this.cachedReplies = null;
      this.messagesById.clear();
    };

    this.eventSource?.addEventListener?.('quick_replies_update', this.handleQuickRepliesUpdate);
    this.eventSource?.addEventListener?.('quick_replies_invalidated', this.handleQuickRepliesInvalidated);
  }

  getBusinessManager() {
    return this.managers?.appBusinessManager || rootScope.managers?.appBusinessManager;
  }

  async loadQuickReplies(force = false) {
    if(!force && Array.isArray(this.cachedReplies)) {
      return this.cachedReplies;
    }
    const businessManager = this.getBusinessManager();
    if(!businessManager?.getQuickReplies) {
      this.cachedReplies = [];
      return this.cachedReplies;
    }
    const result = await businessManager.getQuickReplies({overwrite: force});
    const normalized = normalizeQuickRepliesResult(result);
    this.cachedReplies = normalized.replies;
    this.messagesById = normalized.messagesById;
    return this.cachedReplies;
  }

  async isEligiblePrivateChat(peerId) {
    if(!isPrivateUserPeer(peerId)) {
      return false;
    }
    const usersManager = this.managers?.appUsersManager || rootScope.managers?.appUsersManager;
    if(usersManager?.isBot) {
      try {
        if(await usersManager.isBot(peerId)) {
          return false;
        }
      } catch{
        // Ignore bot lookup failure and continue as private chat.
      }
    }
    return true;
  }

  async checkQuery(query, peerId) {
    const prefix = extractQuickReplyPrefix(query);
    if(prefix === null || !(await this.isEligiblePrivateChat(peerId))) {
      this.hide();
      return false;
    }

    const replies = await this.loadQuickReplies();
    const matches = filterQuickReplies(replies, prefix);
    this.activePeerId = peerId;
    this.matches = matches;

    if(!matches.length) {
      this.hide();
      return false;
    }

    this.render(matches);
    return matches;
  }

  render(matches) {
    if(!this.container || !this.list) {
      this.hidden = !matches.length;
      return;
    }

    this.list.replaceChildren();
    for(const reply of matches) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'quick-reply-helper-item';
      button.dataset.testid = `quick-reply-suggestion-${reply.shortcut_id}`;
      button.dataset.shortcutId = String(reply.shortcut_id);

      const title = document.createElement('span');
      title.className = 'quick-reply-helper-shortcut';
      title.textContent = `/${reply.shortcut}`;

      const preview = document.createElement('span');
      preview.className = 'quick-reply-helper-preview';
      preview.textContent = getQuickReplyPreviewText(reply, this.messagesById);

      button.append(title, preview);
      button.addEventListener('click', () => {
        void this.selectShortcut(reply, this.activePeerId);
      });
      this.list.append(button);
    }

    this.hidden = false;
    this.container.hidden = false;
    this.container.classList.add('is-visible');
  }

  async selectShortcut(shortcutOrId, peerId = this.activePeerId) {
    const shortcutId = typeof shortcutOrId === 'object' ? shortcutOrId?.shortcut_id : shortcutOrId;
    if(shortcutId === undefined || shortcutId === null || !peerId) {
      return false;
    }

    if(this.onSelect) {
      await this.onSelect(shortcutOrId, peerId);
    }

    const businessManager = this.getBusinessManager();
    let result;
    if(businessManager?.sendQuickReplyShortcut) {
      result = await businessManager.sendQuickReplyShortcut(peerId, shortcutId);
    } else if(businessManager?.sendQuickReplyMessages) {
      const replyObj = typeof shortcutOrId === 'object' ?
        shortcutOrId :
        (this.cachedReplies || []).find((item) => item.shortcut_id === shortcutId);
      const ids = replyObj?.top_message ? [replyObj.top_message] : [];
      result = await businessManager.sendQuickReplyMessages({peerId, shortcutId, ids, randomIds: []});
    } else {
      return false;
    }

    this.hide();
    if(this.chatInput?.messageInput) {
      this.chatInput.messageInput.innerHTML = '';
    }
    this.onSent?.({peerId, shortcutId, result});
    return result;
  }

  hide() {
    this.matches = [];
    this.hidden = true;
    if(this.container) {
      this.container.hidden = true;
      this.container.classList.remove('is-visible');
    }
    this.list?.replaceChildren();
  }

  destroy() {
    this.hide();
    this.eventSource?.removeEventListener?.('quick_replies_update', this.handleQuickRepliesUpdate);
    this.eventSource?.removeEventListener?.('quick_replies_invalidated', this.handleQuickRepliesInvalidated);
    this.container?.remove();
    this.container = null;
    this.list = null;
  }
}

export default QuickReplyHelper;
