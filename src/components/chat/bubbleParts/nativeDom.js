export function appendNativeContent(parent, content) {
  if(typeof content === 'function')
    content = content();
  if(Array.isArray(content)) {
    content.forEach((item) => appendNativeContent(parent, item));
    return parent;
  }
  if(content !== undefined && content !== null && content !== false)
    parent.append(content);
  return parent;
}

export function createNativeSpace(amount) {
  const element = document.createElement('div');
  element.style.paddingTop = amount;
  return element;
}
