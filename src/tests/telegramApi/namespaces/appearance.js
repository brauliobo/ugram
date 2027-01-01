import {mediaOf} from '../world/media';
import {extrasFor} from '../world/extras';
import {settingsState} from '../world/settings';

function announce({world, server, me}, target, action) {
  const {message, pts} = world.send(me, target, {action});
  return server.updates(me, [{_: 'updateNewMessage', message, pts, pts_count: 1}]);
}

function resolveTheme(state, theme) {
  return [...state.themes, ...state.sharedThemes || []].find((item) =>
    theme._ === 'inputThemeSlug' ? item.slug === theme.slug : String(item.id) === String(theme.id));
}

function writeTheme({world, me}, params, theme) {
  const state = settingsState(world, me);
  if(!theme) {
    const id = String(world.nextUid++);
    theme = {_: 'theme', id, access_hash: id, pFlags: {creator: true}};
    state.themes.push(theme);
  }
  if(params.settings) {
    theme.settings = params.settings.map(({base_theme, accent_color, message_colors, wallpaper, wallpaper_settings}) => ({
      _: 'themeSettings', base_theme, accent_color, message_colors, pFlags: {},
      wallpaper: wallpaper && {_: 'wallPaperNoFile', id: wallpaper.id, pFlags: {}, settings: wallpaper_settings}
    }));
  }
  if(params.document) theme.document = state.themeFiles.get(String(params.document.id));
  return Object.assign(theme, {slug: params.slug, title: params.title});
}

function catalog(name) {
  return (_, {world}) => ({_: 'emojiList', hash: 0, document_id: world[name] || []});
}

function collectibleStatuses(user) {
  return (user?.savedGifts || [])
    .filter((s) => s.gift?._ === 'starGiftUnique')
    .map((s) => {
      const backdrop = s.gift.attributes?.find((a) => a._ === 'starGiftAttributeBackdrop');
      const model = s.gift.attributes?.find((a) => a._ === 'starGiftAttributeModel');
      const pattern = s.gift.attributes?.find((a) => a._ === 'starGiftAttributePattern');
      return {
        _: 'emojiStatusCollectible',
        pFlags: {},
        collectible_id: s.gift.id,
        document_id: model.document.id,
        title: s.gift.title,
        slug: s.gift.slug,
        pattern_document_id: pattern.document.id,
        center_color: backdrop.center_color,
        edge_color: backdrop.edge_color,
        pattern_color: backdrop.pattern_color,
        text_color: backdrop.text_color
      };
    });
}

export default {
  'account.getCollectibleEmojiStatuses'(_, {world, me}) {
    return {_: 'account.emojiStatuses', hash: 1, statuses: collectibleStatuses(world.users.get(me))};
  },

  'account.updateEmojiStatus'({emoji_status}, {world, me}) {
    const user = world.users.get(me);
    user.emojiStatus = emoji_status._ === 'inputEmojiStatusCollectible' ?
      collectibleStatuses(user).find((item) => String(item.collectible_id) === String(emoji_status.collectible_id)) :
      emoji_status;
    return true;
  },

  'account.getDefaultProfilePhotoEmojis': catalog('profilePhotoEmojis'),
  'account.getDefaultGroupPhotoEmojis': catalog('groupPhotoEmojis'),
  'account.getDefaultBackgroundEmojis': catalog('backgroundEmojis'),

  'account.getDefaultEmojiStatuses'(_, {world}) {
    return {_: 'account.emojiStatuses', hash: 0, statuses: world.defaultStatuses || []};
  },

  'account.getRecentEmojiStatuses'(_, {world, me}) {
    return {_: 'account.emojiStatuses', hash: 0, statuses: settingsState(world, me).recentStatuses || []};
  },

  'account.clearRecentEmojiStatuses'(_, {world, me}) {
    settingsState(world, me).recentStatuses = [];
    world.publish(me, {_: 'updateRecentEmojiStatuses'});
    return true;
  },

  'account.uploadTheme'({file, file_name, mime_type}, {world, me, error}) {
    const store = mediaOf(world);
    const doc = world.files.document({
      mimeType: mime_type, bytes: store.assembleUpload(me, file, error),
      attributes: [{_: 'documentAttributeFilename', file_name}]
    });
    const state = settingsState(world, me);
    state.themeFiles ??= new Map();
    state.themeFiles.set(String(doc.id), doc);
    return doc;
  },

  'account.createTheme'(params, context) {
    return writeTheme(context, params);
  },

  'account.updateTheme'(params, context) {
    const theme = resolveTheme(settingsState(context.world, context.me), params.theme);
    return writeTheme(context, params, theme);
  },

  'account.getTheme'({theme}, {world, me, error}) {
    const found = resolveTheme(settingsState(world, me), theme);
    if(!found) throw error('THEME_INVALID');
    return found;
  },

  'account.saveTheme'({theme, unsave}, {world, me}) {
    const state = settingsState(world, me);
    const item = resolveTheme(state, theme);
    state.themes = state.themes.filter((entry) => entry !== item);
    if(!unsave) state.themes.push(item);
    return true;
  },

  'account.getUniqueGiftChatThemes'({offset, limit}, {world, me}) {
    const gifts = settingsState(world, me).giftThemes || [];
    const end = Number(offset) + limit;
    return {
      _: 'account.chatThemes', hash: 0, chats: [], users: [], themes: gifts.slice(Number(offset), end),
      ...(end < gifts.length && {next_offset: String(end)})
    };
  },

  'messages.setChatTheme'({peer, theme}, context) {
    const {world, me, error} = context;
    const target = world.peerFromInput(me, peer, error);
    const selected = theme._ === 'inputChatThemeUniqueGift' ?
      settingsState(world, me).giftThemes.find((item) => item.gift.slug === theme.slug) :
      {_: 'chatTheme', emoticon: theme.emoticon || ''};
    for(const [id, recipient] of world.recipients(me, target)) {
      world.dialogState(id, recipient).theme = theme._ === 'inputChatThemeEmpty' ? undefined : selected;
    }
    return announce(context, target, {_: 'messageActionSetChatTheme', theme: selected});
  },

  'messages.setChatWallPaper'({peer, wallpaper, settings, pFlags}, context) {
    const {world, me, error, server} = context;
    const target = world.peerFromInput(me, peer, error);
    const paper = wallpaper && extrasFor(world).wallPapersByUser.get(me).find((item) => String(item.id) === String(wallpaper.id));
    const chosen = paper && {...paper, settings};
    for(const [id, recipient] of world.recipients(me, target)) {
      if(id === me || pFlags?.for_both) world.dialogState(id, recipient).wallpaper = chosen;
    }
    if(!wallpaper) return server.updates(me, []);
    return announce(context, target, {_: 'messageActionSetChatWallPaper', wallpaper: chosen, pFlags: pFlags || {}});
  }
};
