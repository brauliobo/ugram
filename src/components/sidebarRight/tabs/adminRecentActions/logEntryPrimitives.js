import backend from '@backend';
import {MediaKind} from '@backend/model';

export function getPhoto(message) {
  return backend.model.message.isRegular(message) &&
    backend.model.media.kind(message.media) === MediaKind.PHOTO &&
    backend.model.media.isPhoto(message.media.photo) ?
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
