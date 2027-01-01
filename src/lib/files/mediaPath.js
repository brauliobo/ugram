import {MIME_TYPE_EXTENSION_MAP} from '@environment/mimeTypeMap';
import {formatFilenameTimestamp} from '@helpers/date/systemDateTime';

const encoder = new TextEncoder();
const folders = {
  images:   ['Photos', 'photo'],
  videos:   ['Videos', 'video'],
  files:    ['Files', 'file'],
  music:    ['Music', 'audio'],
  voice:    ['Voice', 'voice'],
  stickers: ['Stickers', 'sticker'],
  other:    ['Other', 'media']
};

export function mediaPath(account, category, type, original) {
  const [folder, prefix] = folders[category];
  const name = original.split(/[\\/]/).pop().replace(/[<>:"|?*\p{Cc}\p{Cf}]/gu, '_').trim().replace(/^\.+|[. ]+$/g, '');
  const suffix = /\.[a-z0-9]{1,16}$/i.exec(name)?.[0];
  const extension = suffix || '.' + (MIME_TYPE_EXTENSION_MAP[type] || 'bin');
  const stem = (suffix ? name.slice(0, -suffix.length) : name) || prefix + '_' + formatFilenameTimestamp(new Date());
  const safe = stem.replace(/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i, '_$&');
  let base = '';
  let length = 0;
  for(const char of safe) {
    length += encoder.encode(char).length;
    if(length > 215) break;
    base += char;
  }
  return account + '/' + folder + '/' + base + extension;
}

export async function placeMedia(path, create) {
  const dot = path.lastIndexOf('.');
  for(let i = 0; ; ++i) {
    const candidate = i ? path.slice(0, dot) + ' (' + i + ')' + path.slice(dot) : path;
    const id = await create(candidate);
    if(id !== false) return id && {id, path: candidate};
  }
}
