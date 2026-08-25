import styles from '@components/instantView.module.scss';
import {MATH_MARKER_RE, decodeInlineMath} from '@helpers/math/mathMarker';
import loadTemml from '@helpers/math/loadTemml';

let labelIdSeed = 0;

// Message content can supply Temml labels. Namespace every generated id and its references so
// formulas cannot collide with app DOM ids or expose attacker-chosen names on window.
function namespaceLabelIds(element) {
  const labelled = element.querySelectorAll('[id]');
  const referencing = element.querySelectorAll('[href^="#"]');
  if(!labelled.length && !referencing.length) return;

  const prefix = 'tml-label-' + ++labelIdSeed + '-';
  labelled.forEach(node => node.setAttribute('id', prefix + node.getAttribute('id')));
  referencing.forEach(node => node.setAttribute('href', '#' + prefix + node.getAttribute('href').slice(1)));
}

export function renderLatexInto(element, source, isBlock) {
  element.textContent = source;
  loadTemml().then((temml) => {
    try {
      element.textContent = '';
      temml.render(source, element, {displayMode: isBlock, throwOnError: true});
      namespaceLabelIds(element);
    } catch{
      element.textContent = source;
    }
  }, () => {
    element.textContent = source;
  });
}

export function hydrateInlineMath(fragment) {
  const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  let node;
  while((node = walker.nextNode())) {
    if(node.nodeValue.includes('\x02')) textNodes.push(node);
  }

  for(const textNode of textNodes) {
    const text = textNode.nodeValue;
    MATH_MARKER_RE.lastIndex = 0;
    if(!MATH_MARKER_RE.test(text)) continue;

    MATH_MARKER_RE.lastIndex = 0;
    const pieces = document.createDocumentFragment();
    let last = 0;
    let match;
    while((match = MATH_MARKER_RE.exec(text))) {
      if(match.index > last) pieces.append(text.slice(last, match.index));
      const span = document.createElement('span');
      span.className = styles.LatexInline;
      renderLatexInto(span, decodeInlineMath(match[1]), false);
      pieces.append(span);
      last = match.index + match[0].length;
    }
    if(last < text.length) pieces.append(text.slice(last));
    textNode.replaceWith(pieces);
  }
}
