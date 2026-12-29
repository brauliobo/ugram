import findUpClassName from '@helpers/dom/findUpClassName';
import {fastRaf} from '@helpers/schedulers';
import IS_EMOJI_SUPPORTED from '@environment/emojiSupport';
import Emoji from '@config/emoji';
import fixEmoji from '@lib/richTextProcessor/fixEmoji';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import wrapSingleEmoji from '@lib/richTextProcessor/wrapSingleEmoji';
import {makeMediaSize} from '@helpers/mediaSize';
import liteMode from '@helpers/liteMode';
import CustomEmojiElement from '@lib/customEmoji/element';

const loadedURLs = new Set();

export const EMOJI_RECENT_ID = 'Emoji.Recent';
export const EMOJI_RECENT_CATEGORY = [EMOJI_RECENT_ID, 'recent'];
export const CUSTOM_EMOJI_RECENT_ID = '';
export const CUSTOM_EMOJI_RECENT_CATEGORY = [CUSTOM_EMOJI_RECENT_ID, ''];
export const EMOJI_CATEGORIES = [
  ['Emoji.SmilesAndPeople', 'smile'],
  ['Emoji.AnimalsAndNature', 'animals'],
  ['Emoji.FoodAndDrink', 'eats'],
  ['Emoji.TravelAndPlaces', 'car'],
  ['Emoji.ActivityAndSport', 'sport'],
  ['Emoji.Objects', 'lamp'],
  ['Emoji.Flags', 'flag'],
  ['Skin Tones', '']
];
export const EMOJI_ELEMENT_SIZE = makeMediaSize(42, 42);
export const RECENT_MAX_LENGTH = 32;

export function appendEmoji(_emoji, unify = false) {
  if(_emoji.docId) {
    const customEmojiElement = CustomEmojiElement.create(_emoji.docId);
    const spanEmoji = document.createElement('span');
    spanEmoji.classList.add('super-emoji', 'super-emoji-custom');
    spanEmoji.append(customEmojiElement);
    return spanEmoji;
  }
  let {emoji} = _emoji;
  const spanEmoji = document.createElement('span');
  spanEmoji.classList.add('super-emoji', 'super-emoji-regular');
  let el;
  if(unify && !IS_EMOJI_SUPPORTED) {
    el = wrapSingleEmoji(emoji);
  } else {
    emoji = fixEmoji(emoji);
    el = wrapEmojiText(emoji);
  }
  spanEmoji.append(el);
  if(spanEmoji.children.length > 1) {
    const first = spanEmoji.firstElementChild;
    spanEmoji.replaceChildren(first);
  }
  if(spanEmoji.firstElementChild?.tagName === 'IMG') {
    const image = spanEmoji.firstElementChild;
    const url = image.src;
    if(!loadedURLs.has(url)) {
      image.setAttribute('loading', 'lazy');
      const placeholder = document.createElement('span');
      placeholder.classList.add('emoji-placeholder');
      if(liteMode.isAvailable('animations')) {
        image.style.opacity = '0';
        placeholder.style.opacity = '1';
      }
      image.addEventListener('load', () => {
        fastRaf(() => {
          if(liteMode.isAvailable('animations')) {
            image.style.opacity = '';
            placeholder.style.opacity = '';
          }
          spanEmoji.classList.remove('empty');
          loadedURLs.add(url);
        });
      }, {once: true});
      spanEmoji.append(placeholder);
    }
  }
  return spanEmoji;
}

export function getEmojiFromElement(element) {
  const superEmoji = findUpClassName(element, 'super-emoji');
  if(!superEmoji) {
    return;
  }
  const firstElementChild = superEmoji.firstElementChild;
  if(firstElementChild && firstElementChild.classList.contains('custom-emoji')) {
    return {emoji: firstElementChild.dataset.stickerEmoji, docId: firstElementChild.dataset.docId};
  }
  if(element.nodeType === element.TEXT_NODE) {
    return {emoji: element.nodeValue};
  }
  if(element.tagName === 'SPAN' && !element.classList.contains('emoji') && element.firstElementChild) {
    element = element.firstElementChild;
  }
  return {emoji: element.getAttribute('alt') || element.innerText};
}

let sorted;

export function prepareEmojiCategories() {
  if(sorted) {
    return sorted;
  }
  const initial = [
    [CUSTOM_EMOJI_RECENT_CATEGORY, []],
    [EMOJI_RECENT_CATEGORY, []]
  ];
  sorted = new Map(initial);
  for(const emoji in Emoji) {
    const details = Emoji[emoji];
    const i = '' + details;
    const category = EMOJI_CATEGORIES[+i[0] - 1];
    if(!category) {
      continue;
    }
    let list = sorted.get(category);
    if(!list) {
      list = [];
      sorted.set(category, list);
    }
    list[+i.slice(1) || 0] = emoji;
  }
  sorted.delete(EMOJI_CATEGORIES.pop());
  EMOJI_CATEGORIES.unshift(CUSTOM_EMOJI_RECENT_CATEGORY, EMOJI_RECENT_CATEGORY);
  const order = EMOJI_CATEGORIES.map(([id]) => id);
  const entries = [...sorted.entries()].sort((a, b) => order.indexOf(a[0][0]) - order.indexOf(b[0][0]));
  sorted = new Map(entries);
  return sorted;
}
