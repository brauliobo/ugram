export function appendContent(parent, content) {
  const value = typeof content === 'function' ? content() : content;
  if(value === undefined || value === null || value === false) {
    return;
  }
  if(Array.isArray(value)) {
    value.forEach((item) => appendContent(parent, item));
    return;
  }
  if(value instanceof Node) {
    parent.append(value);
    return;
  }
  parent.append(String(value));
}

export function setElementProps(element, props, excluded = []) {
  const excludedSet = new Set(excluded);
  for(const [key, value] of Object.entries(props || {})) {
    if(excludedSet.has(key) || value === undefined || value === null) {
      continue;
    }
    if(key === 'classList' && value) {
      for(const [className, enabled] of Object.entries(value)) {
        element.classList.toggle(className, !!enabled);
      }
      continue;
    }
    if(key === 'style' && typeof value === 'object') {
      Object.assign(element.style, value);
      continue;
    }
    if(key === 'ref' && typeof value === 'function') {
      value(element);
      continue;
    }
    if(key.startsWith('on') && typeof value === 'function') {
      const eventName = key.slice(2).replace(/^:/, '').toLowerCase();
      element.addEventListener(eventName, value);
      continue;
    }
    if(key === 'disabled') {
      element.toggleAttribute('disabled', !!value);
      continue;
    }
    if(key === 'tabIndex') {
      element.tabIndex = value;
      continue;
    }
    if(key === 'aria-label' || key === 'aria-pressed' || key === 'aria-checked' || key === 'aria-disabled' || key === 'role') {
      element.setAttribute(key, String(value));
      continue;
    }
    if(key in element && !key.startsWith('data-')) {
      try {
        element[key] = value;
        continue;
      } catch(error) {
        // Attribute assignment below is the correct fallback for SVG/custom properties.
      }
    }
    element.setAttribute(key, String(value));
  }
}
