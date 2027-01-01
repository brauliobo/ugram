import userPreferences from '@lib/userPreferences';

const EMOTICON_REPLACER_NAMESPACE = 'composerEmoticons';

/**
 * Classic tdesktop ASCII emoticon -> Unicode emoji map.
 */
const EMOTICON_REPLACEMENT_MAP = Object.freeze({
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
const CODE_ANCESTOR_SELECTOR = 'pre, code, [data-markup*="monospace"], [data-language]';

export function isReplaceEmoticonsEnabled() {
  const ns = userPreferences.getNamespace(EMOTICON_REPLACER_NAMESPACE, {
    fallback: {replaceEmoticons: true}
  });
  if(ns && typeof ns.replaceEmoticons === 'boolean') {
    return ns.replaceEmoticons;
  }
  return true;
}

export function setReplaceEmoticonsEnabled(enabled) {
  const nextValue = Boolean(enabled);
  userPreferences.patchNamespace(
    EMOTICON_REPLACER_NAMESPACE,
    {replaceEmoticons: nextValue}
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

function replaceEmoticonBeforeCursor(text) {
  const match = TRAILING_TOKEN_RE.exec(text);
  if(!match) return;
  const [, boundary, token, whitespace] = match;
  if(!Object.hasOwn(EMOTICON_REPLACEMENT_MAP, token)) return;
  const prefix = text.slice(0, match.index + boundary.length);
  if(isInsideMarkdownCode(prefix)) return;
  return prefix + EMOTICON_REPLACEMENT_MAP[token] + whitespace;
}

/**
 * Applies emoticon auto-replacement inside a contenteditable composer input
 * right before the collapsed caret, skipping code/pre formatted ancestors.
 */
export function applyEmoticonReplacementAtCaret(input) {
  if(!input || !isReplaceEmoticonsEnabled()) {
    return false;
  }
  const doc = input.ownerDocument;
  const win = doc?.defaultView;
  const selection = win?.getSelection?.();
  if(!selection || !selection.rangeCount || !selection.isCollapsed) {
    return false;
  }
  const range = selection.getRangeAt(0);
  const node = range.startContainer;
  if(!node || node.nodeType !== 3 || !input.contains(node)) {
    return false;
  }
  const parentEl = node.parentElement;
  if(parentEl && parentEl !== input) {
    const codeAncestor = parentEl.closest(CODE_ANCESTOR_SELECTOR);
    if(codeAncestor && input.contains(codeAncestor)) {
      return false;
    }
  }

  const value = node.nodeValue || '';
  const caretOffset = range.startOffset;
  const beforeCaret = value.slice(0, caretOffset);
  const afterCaret = value.slice(caretOffset);
  const replacement = replaceEmoticonBeforeCursor(beforeCaret);
  if(!replacement) return false;

  node.nodeValue = replacement + afterCaret;
  const nextRange = doc.createRange();
  nextRange.setStart(node, replacement.length);
  nextRange.collapse(true);
  selection.removeAllRanges();
  selection.addRange(nextRange);
  return true;
}
