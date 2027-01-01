export function webPagesOf(world) {
  if(!world._contentWebPages) {
    world._contentWebPages = new Map();
  }
  return world._contentWebPages;
}

export function registerWebPage(world, webpage) {
  webPagesOf(world).set(webpage.url, webpage);
  return webpage;
}

export function deepLinksOf(world) {
  if(!world._contentDeepLinks) {
    world._contentDeepLinks = new Map();
  }
  return world._contentDeepLinks;
}

export function registerDeepLink(world, path, {message, entities = []} = {}) {
  deepLinksOf(world).set(path, {message, entities});
}
