export function appendContent(target, content) {
  if(content === undefined || content === null || content === false) return;
  if(typeof content === 'function') {
    appendContent(target, content());
    return;
  }
  if(Array.isArray(content)) {
    content.forEach((item) => appendContent(target, item));
    return;
  }
  if(content instanceof Node) {
    target.append(content);
    return;
  }
  target.append(document.createTextNode(String(content)));
}

export function setRef(ref, value) {
  if(typeof ref === 'function') {
    ref(value);
  } else if(ref && typeof ref === 'object') {
    ref.value = value;
  }
}

export function createSvg(markup) {
  const template = document.createElement('template');
  template.innerHTML = markup.trim();
  return template.content.firstElementChild;
}
