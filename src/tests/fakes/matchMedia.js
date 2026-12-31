/** `window.matchMedia` for a light-scheme desktop: width queries follow `innerWidth`. */
export function matchMedia(media) {
  const list = new EventTarget();
  const matches = () => media.split(',').some((query) => query.split(' and ').every((part) => {
    const feature = /\(\s*([\w-]+)\s*(?::\s*([\w.-]+))?\s*\)/.exec(part);
    if(!feature) {
      return /^\s*(all|screen)\s*$/.test(part);
    }

    const [, name, value] = feature;
    switch(name) {
      case 'min-width': return window.innerWidth >= parseFloat(value);
      case 'max-width': return window.innerWidth <= parseFloat(value);
      case 'min-height': return window.innerHeight >= parseFloat(value);
      case 'max-height': return window.innerHeight <= parseFloat(value);
      case 'prefers-color-scheme': return value === 'light';
      case 'hover': return value !== 'none';
      case 'pointer': return value === 'fine';
      default: return false;
    }
  }));

  return Object.defineProperties(Object.assign(list, {
    media,
    onchange: null,
    addListener: (listener) => list.addEventListener('change', listener),
    removeListener: (listener) => list.removeEventListener('change', listener)
  }), {matches: {get: matches, enumerable: true}});
}
