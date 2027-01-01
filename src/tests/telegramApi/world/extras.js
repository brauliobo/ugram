import {peerUser} from './entities';
import {setDialogFilter} from './chatlist';

const worldExtras = new WeakMap();

export function extrasFor(world) {
  let state = worldExtras.get(world);
  if(!state) {
    state = {
      ringtonesByUser: new Map(),
      wallPapersByUser: new Map(),
      tones: new Map(),
      compositions: [],
      savedTonesByUser: new Map()
    };
    worldExtras.set(world, state);
  }
  return state;
}

export function addRingtone(world, userId, {name = 'Chime.ogg', duration = 2} = {}) {
  const doc = world.files.document({
    mimeType: 'audio/ogg',
    bytes: new Uint8Array([1, 2, 3, 4]),
    attributes: [
      {_: 'documentAttributeFilename', file_name: name},
      {_: 'documentAttributeAudio', pFlags: {}, duration}
    ]
  });
  const state = extrasFor(world);
  let list = state.ringtonesByUser.get(userId);
  if(!list) {
    list = [];
    state.ringtonesByUser.set(userId, list);
  }
  list.push(doc);
  return doc;
}

export function addAiTone(world, {
  id = 1001,
  slug = 'formal',
  title = 'Formal',
  prompt = 'Write formally.',
  before = 'hey u free?',
  after = 'Hello, are you available?',
  creator = false
} = {}) {
  const tone = {
    _: 'aiComposeTone',
    pFlags: creator ? {creator: true} : {},
    id,
    access_hash: id * 17,
    slug,
    title,
    prompt,
    example_english: {
      _: 'aiComposeToneExample',
      from: {_: 'textWithEntities', text: before, entities: []},
      to: {_: 'textWithEntities', text: after, entities: []}
    }
  };
  extrasFor(world).tones.set(String(id), tone);
  return tone;
}

export function savedTonesFor(world, userId) {
  const state = extrasFor(world);
  let set = state.savedTonesByUser.get(userId);
  if(!set) {
    set = new Set();
    state.savedTonesByUser.set(userId, set);
  }
  return set;
}

export function addStory(world, id, options) {
  const peer = id > 0 ? peerUser(id) : world.chats.get(-id).peer;
  return world.stories.addStory(peer, {pinned: false, notify: false, ...options});
}

export function addDialogFilter(world, userId, {id = 2, title = 'Work'} = {}) {
  return setDialogFilter(world, userId, id, {title}, {notify: false});
}
