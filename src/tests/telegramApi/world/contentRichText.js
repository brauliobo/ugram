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
