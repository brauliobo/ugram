import userPreferences from '@lib/userPreferences';

export const EMOTICON_REPLACER_NAMESPACE = 'composerEmoticons';

/**
 * Classic tdesktop ASCII emoticon -> Unicode emoji map.
 */
export const EMOTICON_REPLACEMENT_MAP = Object.freeze({
  ':)': '😊',
  ':-)': '😊',
  ':(': '😞',
  ':-(': '😞',
  ':D': '😃',
  ':-D': '😃',
  ':d': '😃',
  ':-d': '😃',
  ';)': '😉',
  ';-)': '😉',
  ':P': '😛',
  ':-P': '😛',
  ':p': '😛',
  ':-p': '😛',
  ';P': '😜',
  ';-P': '😜',
  ';p': '😜',
  ';-p': '😜',
  '<3': '❤️',
  '</3': '💔',
  ':/': '😕',
  ':-/': '😕',
  ':\\': '😕',
  ':-\\': '😕',
  ':O': '😮',
  ':-O': '😮',
  ':o': '😮',
  ':-o': '😮',
  'B)': '😎',
  'B-)': '😎',
  '8)': '😎',
  '8-)': '😎',
  ':\'(': '😢',
  ':\'-(': '😢',
  ':*': '😘',
  ':-*': '😘',
  'o_O': '😳',
  'O_o': '😳',
  'o_o': '😳',
  'O_O': '😳',
  ':|': '😐',
  ':-|': '😐',
  '>:(': '😠',
  '>:-(': '😠',
  'D:': '😧',
  '^_^': '😊',
  '-_-': '😑',
  ':3': '😺',
  'xD': '😆',
  'XD': '😆',
  'O:)': '😇',
  'O:-)': '😇',
  '3:)': '😈',
  '3:-)': '😈',
  ':$': '😳',
  ':-$': '😳',
  ':S': '😖',
  ':-S': '😖',
  '(y)': '👍',
  '(n)': '👎'
});

const TRAILING_TOKEN_RE = /(^|[\s\u00A0])([^\s\u00A0]+)([\s\u00A0])$/;
const END_TOKEN_RE = /(^|[\s\u00A0])([^\s\u00A0]+)$/;
const CODE_ANCESTOR_SELECTOR = 'pre, code, [data-markup*="monospace"], [data-language]';

export function isReplaceEmoticonsEnabled(options = {}) {
  const ns = userPreferences.getNamespace(EMOTICON_REPLACER_NAMESPACE, {
    fallback: {replaceEmoticons: true},
    storage: options.storage
  });
  if(ns && typeof ns.replaceEmoticons === 'boolean') {
    return ns.replaceEmoticons;
  }
  return true;
}

export function setReplaceEmoticonsEnabled(enabled, options = {}) {
  const nextValue = Boolean(enabled);
  userPreferences.patchNamespace(
    EMOTICON_REPLACER_NAMESPACE,
    {replaceEmoticons: nextValue},
    {storage: options.storage}
  );
  return nextValue;
}

export function subscribeReplaceEmoticons(listener) {
  return userPreferences.subscribeNamespace(EMOTICON_REPLACER_NAMESPACE, (payload) => {
    const data = payload && typeof payload === 'object' && 'value' in payload ? payload.value : payload;
    const enabled = data && typeof data.replaceEmoticons === 'boolean' ? data.replaceEmoticons : true;
    listener(enabled);
  });
}

function isInsideMarkdownCode(text) {
  let inFence = false;
  let inInline = false;
  for(let i = 0; i < text.length; ++i) {
    if(text[i] === '`') {
      if(!inInline && text[i + 1] === '`' && text[i + 2] === '`') {
        inFence = !inFence;
        i += 2;
      } else if(!inFence) {
        inInline = !inInline;
      }
    }
  }
  return inFence || inInline;
}

/**
 * Replaces a classic ASCII emoticon immediately before the cursor on a whitespace
 * boundary, returning replacement metadata without corrupting URLs or code spans.
 */
export function replaceEmoticonBeforeCursor(text, options = {}) {
  const noChange = {
    replaced: false,
    text: typeof text === 'string' ? text : '',
    emoticon: null,
    emoji: null,
    start: -1,
    end: -1
  };
  if(typeof text !== 'string' || !text.length) {
    return noChange;
  }
  const {
    enabled = true,
    respectPreference = false,
    requireTrailingWhitespace = true,
    storage
  } = options;
  if(!enabled || (respectPreference && !isReplaceEmoticonsEnabled({storage}))) {
    return noChange;
  }

  const pattern = requireTrailingWhitespace ? TRAILING_TOKEN_RE : END_TOKEN_RE;
  const match = pattern.exec(text);
  if(!match) {
    return noChange;
  }

  const leadingBoundary = match[1];
  const token = match[2];
  const trailingWhitespace = match[3] || '';
  if(!Object.prototype.hasOwnProperty.call(EMOTICON_REPLACEMENT_MAP, token)) {
    return noChange;
  }

  const tokenStart = match.index + leadingBoundary.length;
  const prefixBeforeToken = text.slice(0, tokenStart);
  if(isInsideMarkdownCode(prefixBeforeToken)) {
    return noChange;
  }

  const emoji = EMOTICON_REPLACEMENT_MAP[token];
  const nextText = prefixBeforeToken + emoji + trailingWhitespace;
  return {
    replaced: true,
    text: nextText,
    emoticon: token,
    emoji,
    start: tokenStart,
    end: tokenStart + token.length
  };
}

/**
 * Applies emoticon auto-replacement inside a contenteditable composer input
 * right before the collapsed caret, skipping code/pre formatted ancestors.
 */
export function applyEmoticonReplacementAtCaret(input, options = {}) {
  if(!input || !isReplaceEmoticonsEnabled(options)) {
    return {replaced: false, text: '', emoticon: null, emoji: null, start: -1, end: -1};
  }
  const doc = input.ownerDocument;
  const win = doc?.defaultView;
  const selection = win?.getSelection?.();
  if(!selection || !selection.rangeCount || !selection.isCollapsed) {
    return {replaced: false, text: '', emoticon: null, emoji: null, start: -1, end: -1};
  }
  const range = selection.getRangeAt(0);
  const node = range.startContainer;
  if(!node || node.nodeType !== 3 || !input.contains(node)) {
    return {replaced: false, text: '', emoticon: null, emoji: null, start: -1, end: -1};
  }
  const parentEl = node.parentElement;
  if(parentEl && parentEl !== input) {
    const codeAncestor = parentEl.closest(CODE_ANCESTOR_SELECTOR);
    if(codeAncestor && input.contains(codeAncestor)) {
      return {replaced: false, text: '', emoticon: null, emoji: null, start: -1, end: -1};
    }
  }

  const value = node.nodeValue || '';
  const caretOffset = range.startOffset;
  const beforeCaret = value.slice(0, caretOffset);
  const afterCaret = value.slice(caretOffset);
  const result = replaceEmoticonBeforeCursor(beforeCaret, {
    ...options,
    enabled: true,
    respectPreference: false
  });
  if(!result.replaced) {
    return result;
  }

  node.nodeValue = result.text + afterCaret;
  const nextRange = doc.createRange();
  nextRange.setStart(node, result.text.length);
  nextRange.collapse(true);
  selection.removeAllRanges();
  selection.addRange(nextRange);
  return result;
}
