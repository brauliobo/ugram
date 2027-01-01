import {mediaOf} from '../world/media';

function previews({bot, lang_code = ''}, {world, me, error}, owner = true) {
  const user = world.users.get(world.peerFromInput(me, bot, error).user_id);
  if(!user.botHasMainApp || (owner && user.ownerId !== me)) throw error('BOT_INVALID');
  const languages = user.previews ??= new Map();
  const items = languages.get(lang_code) || [];
  const save = () => {
    if(items.length) languages.set(lang_code, items);
    else languages.delete(lang_code);
    user.botInfo.pFlags.has_preview_medias = !!languages.size;
  };
  const index = (input) => {
    const position = items.findIndex(({media}) => {
      const file = input._ === 'inputMediaPhoto' ? media.photo : media.document;
      return file && String(file.id) === String(input.id.id);
    });
    if(position < 0) throw new Error('Unknown preview');
    return position;
  };
  const create = (input) => ({
    _: 'botPreviewMedia', date: world.now, media: mediaOf(world).materializeInputMedia(me, input, error)
  });
  return {items, languages, index, create, save};
}

export default {
  'bots.getPreviewMedias'(params, context) {
    const {languages, items} = previews(params, context, false);
    return languages.get(context.world.users.get(context.me).languageCode) || items;
  },
  'bots.getPreviewInfo'(params, context) {
    const {languages, items} = previews(params, context);
    return {_: 'bots.previewInfo', media: items, lang_codes: [...languages.keys()].filter(Boolean)};
  },
  'bots.addPreviewMedia'(params, context) {
    const {items, create, save} = previews(params, context);
    const item = create(params.media);
    items.push(item);
    save();
    return item;
  },
  'bots.editPreviewMedia'(params, context) {
    const {items, index, create} = previews(params, context);
    const item = create(params.new_media);
    items[index(params.media)] = item;
    return item;
  },
  'bots.deletePreviewMedia'(params, context) {
    const {items, index, save} = previews(params, context);
    for(const input of params.media) items.splice(index(input), 1);
    save();
    return true;
  },
  'bots.reorderPreviewMedias'(params, context) {
    const {items, index} = previews(params, context);
    const order = params.order.map(index);
    if(new Set(order).size !== items.length || order.length !== items.length) throw new Error('Invalid preview order');
    items.splice(0, items.length, ...order.map(i => items[i]));
    return true;
  }
};
