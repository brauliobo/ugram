const worldExtras = new WeakMap();

export function extrasFor(world) {
  let state = worldExtras.get(world);
  if(!state) {
    state = {
      ringtonesByUser: new Map(),
      notifySettingsByUser: new Map(),
      tones: new Map(),
      savedTonesByUser: new Map(),
      storiesByPeer: new Map(),
      stickerSets: new Map(),
      recentStickersByUser: new Map(),
      filtersByUser: new Map()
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

export function addStory(world, peerId, {
  id = 1,
  out = true,
  pinned = false,
  date = world.now,
  caption = 'Story text',
  expireDate = world.now + 86400
} = {}) {
  const state = extrasFor(world);
  let map = state.storiesByPeer.get(peerId);
  if(!map) {
    map = new Map();
    state.storiesByPeer.set(peerId, map);
  }
  const photo = world.files.media.photo({width: 240, height: 320, thumb: true, stripped: true});
  const story = {
    _: 'storyItem',
    pFlags: {
      out: out || undefined,
      pinned: pinned || undefined,
      public: true
    },
    id,
    date,
    expire_date: expireDate,
    caption,
    media: {
      _: 'messageMediaPhoto',
      pFlags: {},
      photo
    }
  };
  map.set(id, story);
  return story;
}

export function addStickerSet(world, {
  id = 9001,
  shortName = 'party_pack',
  title = 'Party Pack',
  emoji = '🎉',
  installed = true
} = {}) {
  const doc = world.files.sticker(emoji);
  const set = {
    _: 'stickerSet',
    pFlags: {},
    ...(installed ? {installed_date: world.now} : {}),
    id,
    access_hash: id * 31,
    title,
    short_name: shortName,
    count: 1,
    hash: 1,
    thumbs: [],
    thumb_dc_id: 2,
    thumb_version: 1
  };
  const full = {
    _: 'messages.stickerSet',
    set,
    packs: [{_: 'stickerPack', emoticon: emoji, documents: [doc.id]}],
    keywords: [],
    documents: [doc]
  };
  extrasFor(world).stickerSets.set(String(id), full);
  return full;
}

export function recentStickersFor(world, userId) {
  const state = extrasFor(world);
  let list = state.recentStickersByUser.get(userId);
  if(!list) {
    list = [];
    state.recentStickersByUser.set(userId, list);
  }
  return list;
}

export function addDialogFilter(world, userId, {id = 2, title = 'Work'} = {}) {
  const state = extrasFor(world);
  let list = state.filtersByUser.get(userId);
  if(!list) {
    list = [{_: 'dialogFilterDefault'}];
    state.filtersByUser.set(userId, list);
  }
  const filter = {
    _: 'dialogFilter',
    pFlags: {},
    id,
    title: {_: 'textWithEntities', text: title, entities: []},
    pinned_peers: [],
    include_peers: [],
    exclude_peers: []
  };
  list.push(filter);
  return filter;
}
