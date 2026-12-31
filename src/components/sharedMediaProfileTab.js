import backend from '@backend';
import {ProfileTabKind} from '@backend/model';

const PROFILE_TAB_KIND_BY_MEDIA_TYPE = Object.freeze({
  stories: ProfileTabKind.POSTS,
  gifts: ProfileTabKind.GIFTS,
  media: ProfileTabKind.MEDIA,
  files: ProfileTabKind.FILES,
  music: ProfileTabKind.MUSIC,
  voice: ProfileTabKind.VOICE,
  links: ProfileTabKind.LINKS,
  gifs: ProfileTabKind.GIFS
});

const MEDIA_TYPE_BY_PROFILE_TAB_KIND = Object.freeze({
  [ProfileTabKind.POSTS]: 'stories',
  [ProfileTabKind.GIFTS]: 'gifts',
  [ProfileTabKind.MEDIA]: 'media',
  [ProfileTabKind.FILES]: 'files',
  [ProfileTabKind.MUSIC]: 'music',
  [ProfileTabKind.VOICE]: 'voice',
  [ProfileTabKind.LINKS]: 'links',
  [ProfileTabKind.GIFS]: 'gifs'
});

export function getProfileTabForMediaType(type) {
  const kind = PROFILE_TAB_KIND_BY_MEDIA_TYPE[type];
  return kind ? backend.model.input.profileTab(kind) : undefined;
}

export function getMediaTypeForProfileTab(tab) {
  if(!tab) {
    return undefined;
  }
  const kind = backend.model.peer.profileTabKind(tab);
  return MEDIA_TYPE_BY_PROFILE_TAB_KIND[kind];
}
export function canSetMainProfileTabForMediaType(type, options) {
    if (!getProfileTabForMediaType(type)) {
        return false;
    }
    return options.isEditableBroadcast ||
        options.isSavedMessages ||
        (options.isSelf && (type === 'stories' || type === 'gifts'));
}
export function orderMediaTabsByMain(tabs, mainType, isVisible = () => true) {
    const ordered = [...tabs];
    const mainIndex = ordered.findIndex((tab) => tab.type === mainType && isVisible(tab));
    if (mainIndex <= 0) {
        return ordered;
    }
    const [mainTab] = ordered.splice(mainIndex, 1);
    ordered.unshift(mainTab);
    return ordered;
}
