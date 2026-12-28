export default async function searchByTag(options) {
  options.activateSearch(options.query);
  if(!options.username) {
    return;
  }

  let peer;
  try {
    peer = await options.resolveUsername(options.username);
  } catch(err) {
    if(options.isCurrent()) {
      options.onResolveError(err);
    }

    return;
  }

  if(!options.isCurrent()) {
    return;
  }

  await options.openPeer(peer);
  if(options.isCurrent()) {
    options.activateSearch(options.query);
  }
}
