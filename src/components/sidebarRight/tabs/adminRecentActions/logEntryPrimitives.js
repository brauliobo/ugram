export function getPhoto(message) {
  return message?._ === 'message' && message.media?._ === 'messageMediaPhoto' && message.media.photo?._ === 'photo' ?
    message.media.photo :
    undefined;
}

export function diffFlags(previous = {}, next = {}) {
  const newFlags = [];
  const oldFlags = [];
  const keys = new Set([...Object.keys(previous || {}), ...Object.keys(next || {})]);
  for(const key of keys) {
    if(!previous?.[key] && next?.[key]) newFlags.push(key);
    if(previous?.[key] && !next?.[key]) oldFlags.push(key);
  }
  return {new: newFlags, old: oldFlags};
}
