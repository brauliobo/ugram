import htmlToSpan from '@helpers/dom/htmlToSpan';
import {setDirection} from '@helpers/dom/setInnerHTML';
import I18n, {i18n, join} from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import wrapPlainText from '@lib/richTextProcessor/wrapPlainText';
import {truncateTextWithEntities} from '@lib/richTextProcessor/truncateTextWithEntities';
import rootScope from '@lib/rootScope';
import topicAvatar from '@components/topicAvatar';
import {wrapCustomEmojiAwaited} from '@components/wrappers/customEmoji';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import wrapMessageForReply from '@components/wrappers/messageForReply';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import backend from '@backend';
import {GENERAL_TOPIC_ID} from '@backend/constants';

export const MAX_ANSWER_TEXT_LENGTH = 20;

export const TODO_JOIN_OPTIONS = {
  delimiter: ', ',
  prepend: '"',
  append: '"',
  wrap: (el) => {
    const b = document.createElement('b');
    b.append(el);
    return b;
  }
};

export async function wrapLinkToMessage(options) {
  const wrapped = await wrapMessageForReply(options);
  if(options.plain) {
    return wrapped;
  }
  const a = document.createElement('i');
  a.dataset.savedFrom = options.message.peerId + '_' + options.message.mid;
  a.append(wrapped);
  setDirection(a);
  return a;
}

export function wrapSomeText(text, plain, entities) {
  return plain ? text : htmlToSpan(wrapEmojiText(text, false, entities));
}

export function joinTexts(texts, params) {
  const {delimiter, prepend, append} = params;
  const fragment = document.createDocumentFragment();
  let first = true;
  for(const it of texts) {
    if(first) {
      first = false;
    } else {
      fragment.append(delimiter);
    }
    if(prepend) {
      fragment.append(prepend);
    }
    if(params.wrap) {
      fragment.append(params.wrap(it));
    } else {
      fragment.append(it);
    }
    if(append) {
      fragment.append(append);
    }
  }
  return fragment;
}

export function getNameDivHTML(peerId, plain, accountBackend) {
  return plain ?
    getPeerTitle({peerId, plainText: plain, accountBackend, useManagers: !!accountBackend}) :
    wrapPeerTitle({peerId, accountBackend, useManagers: !!accountBackend});
}

export function wrapTruncatedText(text, entities, maxLength, plain) {
  const truncated = truncateTextWithEntities(text, entities, maxLength);
  if(plain) {
    return wrapPlainText(truncated.text, truncated.entities);
  }
  return htmlToSpan(wrapEmojiText(truncated.text, false, truncated.entities));
}

export async function getSeveralNameDivHTML(peerIds, plain, args, accountBackend) {
  if(peerIds.length === 1) {
    return getNameDivHTML(peerIds[0], plain, accountBackend);
  }
  const joined = join(await Promise.all(peerIds.map((peerId) => getNameDivHTML(peerId, plain, accountBackend))), false, plain);
  if(plain) {
    return Array.isArray(joined) ? joined.join('') : joined;
  }
  const fragment = document.createElement('span');
  fragment.append(...joined);
  if(args) {
    args.push(fragment);
  }
  return fragment;
}

export async function wrapTopicIcon(options) {
  const topic = options.topic;
  const topicIcon = backend.model.dialog.topicIcon(topic);
  let iconEmojiId = topicIcon?.emojiId;
  if((topic === null || topic === void 0 ? void 0 : topic.id) === GENERAL_TOPIC_ID) {
    iconEmojiId = '5390854796011906616';
  }
  if(!iconEmojiId) {
    if(options.plain) {
      return '';
    }
    return topicAvatar(
      topicIcon?.color,
      topic === null || topic === void 0 ? void 0 : topic.title
    );
  }
  const accountBackend = options.accountBackend || backend;
  return options.plain ?
    accountBackend.stickers.getCustomEmoji(iconEmojiId).then((doc) => doc.stickerEmojiRaw) :
    wrapCustomEmojiAwaited(Object.assign(Object.assign({}, options), {docIds: [iconEmojiId]})).then((fragment) => {
      fragment.lastElementChild.classList.add('topic-icon');
      if(fragment.childNodes.length === 1 && fragment.firstElementChild) {
        return fragment.firstElementChild;
      }
      const span = document.createElement('span');
      span.append(fragment);
      return span;
    });
}

export function wrapMessageActionTopicIcon(options) {
  const action = options.message.action;
  return wrapTopicIcon(Object.assign(Object.assign({}, options), {topic: action}));
}

export async function wrapMessageActionTopicIconAndName(options) {
  const action = options.message.action;
  const span = document.createElement('span');
  span.classList.add('topic-name');
  span.append(await wrapMessageActionTopicIcon(options), wrapSomeText(action.title, options.plain));
  return span;
}

export function wrapMessageGiveawayResults(action, plain) {
  let langPackKey = 'Giveaway.Results';
  const {winnersCount, unclaimedCount} = backend.model.media.giveawayDetails(action);
  let args = [winnersCount];
  const setCombined = (addLangPackKey, addArgs) => {
    args = [
      plain ?
        I18n.format(langPackKey, true, args) :
        i18n(langPackKey, args)
    ];
    langPackKey = 'Giveaway.Results.Combined';
    args.push(plain ?
      I18n.format(addLangPackKey, true, addArgs) :
      i18n(addLangPackKey, addArgs));
  };
  if(!winnersCount) {
    langPackKey = backend.model.message.isActionStars(action) ? 'Giveaway.Results.NoWinners.Stars' : 'Giveaway.Results.NoWinners';
    args = [unclaimedCount];
  } else if(unclaimedCount) {
    setCombined('Giveaway.Results.Unclaimed', [unclaimedCount]);
  }
  return {langPackKey, args};
}
