import {mediaOf} from '../world/media';
import {sniffImageDimensions} from '../world/mediaBytes';

const WALLPAPERS_STORE = Symbol.for('ugram.wallPapersStore');

function wallPapersOf(world) {
  let map = world[WALLPAPERS_STORE];
  if(!map) {
    map = new Map();
    world[WALLPAPERS_STORE] = map;
  }
  return map;
}

export default {
  'account.getWallPapers'(params, {world, me}) {
    const byUser = wallPapersOf(world);
    const list = byUser.get(me) || [];
    return {
      _: 'account.wallPapers',
      hash: '0',
      wallpapers: list
    };
  },

  'account.uploadWallPaper'({file, mime_type, settings}, {world, me, error}) {
    const store = mediaOf(world);
    const bytes = store.assembleUpload(me, file, error);
    const dims = sniffImageDimensions(bytes) ?? {w: 160, h: 120};
    const doc = store.registerDocument({
      mimeType: mime_type || 'image/jpeg',
      bytes,
      width: dims.w,
      height: dims.h,
      thumb: true,
      stripped: true,
      attributes: [
        {_: 'documentAttributeImageSize', w: dims.w, h: dims.h},
        {_: 'documentAttributeFilename', file_name: file?.name || 'wallpaper.jpg'}
      ]
    });
    const id = String(world.nextUid++);
    const wallPaper = {
      _: 'wallPaper',
      pFlags: {creator: true},
      id,
      access_hash: String(Number(id) * 7919),
      slug: `wp-${id}`,
      document: doc,
      settings: settings || {_: 'wallPaperSettings', pFlags: {}}
    };
    const byUser = wallPapersOf(world);
    const list = byUser.get(me) || [];
    list.unshift(wallPaper);
    byUser.set(me, list);
    return wallPaper;
  },

  'account.installWallPaper'() {
    return true;
  }
};
