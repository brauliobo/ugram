import {peerUser} from './entities';

const SHELL_STATE = Symbol.for('telegramApi.world.shell');

function stateOf(world) {
  let state = world[SHELL_STATE];
  if(!state) {
    state = {
      topPeers: new Map(),
      stickerSets: new Map(),
      deepLinks: new Map(),
      searchPostsFlood: {remains: 9, totalDaily: 10, waitTill: 0, starsAmount: 10}
    };
    world[SHELL_STATE] = state;
  }
  return state;
}

export function addTopPeer(world, owner, target) {
  const {topPeers} = stateOf(world);
  const list = topPeers.get(owner.id) ?? [];
  const peer = target.peer ?? peerUser(target.id);
  if(!list.some((item) => item.user_id === peer.user_id && item.chat_id === peer.chat_id && item.channel_id === peer.channel_id)) {
    list.push(peer);
    topPeers.set(owner.id, list);
  }
}

export function topPeersOf(world, ownerId) {
  return stateOf(world).topPeers.get(ownerId) ?? [];
}

export function addStickerSet(world, {shortName, title, emojis = ['👍']}) {
  const {stickerSets} = stateOf(world);
  const id = stickerSets.size + 100;
  const documents = emojis.map((emoji) => world.files.sticker(emoji));
  const packs = emojis.map((emoticon, i) => ({
    _: 'stickerPack',
    emoticon,
    documents: [documents[i].id]
  }));
  const set = {
    _: 'stickerSet',
    pFlags: {},
    id,
    access_hash: id * 7919,
    title: title ?? shortName,
    short_name: shortName,
    count: documents.length,
    hash: id
  };
  const entry = {_: 'messages.stickerSet', set, packs, keywords: [], documents};
  stickerSets.set(shortName.toLowerCase(), entry);
  return entry;
}

export function stickerSetOf(world, shortName) {
  return stateOf(world).stickerSets.get(String(shortName || '').toLowerCase());
}

export function setDeepLinkInfo(world, path, {message, updateApp = false, entities} = {}) {
  stateOf(world).deepLinks.set(path, {
    _: 'help.deepLinkInfo',
    pFlags: {...(updateApp && {update_app: true})},
    message,
    ...(entities?.length && {entities})
  });
}

export function deepLinkInfoOf(world, path) {
  return stateOf(world).deepLinks.get(path) ?? {_: 'help.deepLinkInfoEmpty'};
}

export function setSearchPostsFlood(world, patch) {
  Object.assign(stateOf(world).searchPostsFlood, patch);
}

export function searchPostsFloodOf(world) {
  return stateOf(world).searchPostsFlood;
}
