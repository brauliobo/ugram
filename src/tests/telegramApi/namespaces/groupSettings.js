import {channelOf} from './channelsGroups';
import {chatOf} from './messagesGroups';
import {canAdminister, isChannel} from '../world/groups';
import {setChatReactions} from '../world/reactions';
import {stickersOf} from '../world/stickers';

function changed({world}, chat) {
  const update = isChannel(chat) ? {_: 'updateChannel', channel_id: chat.id} : {_: 'updateChat', chat_id: chat.id};
  chat.members.forEach((id) => world.publish(id, update));
  return update;
}

function setPack(context, channel, input, field) {
  const chat = channelOf(context, channel);
  chat[field] = input._ === 'inputStickerSetEmpty' ? undefined : stickersOf(context.world).getByInput(input).set;
  changed(context, chat);
  return true;
}

export default {
  'messages.setChatAvailableReactions'({peer, available_reactions, reactions_limit, paid_enabled}, context) {
    const {server, me, error} = context;
    const chat = chatOf(context, peer);
    if(!canAdminister(chat, me, 'change_info')) throw error('CHAT_ADMIN_REQUIRED');
    setChatReactions(chat, {
      availableReactions: available_reactions,
      reactionsLimit: reactions_limit,
      paidReactionsAvailable: paid_enabled
    });
    return server.updates(me, [changed(context, chat)]);
  },

  'channels.getGroupsForDiscussion'(_, {world, me}) {
    const chats = [...world.chats.values()]
    .filter((chat) => ['group', 'supergroup'].includes(chat.kind) && !chat.deleted && !chat.linkedChatId &&
      !chat.forum && canAdminister(chat, me, 'change_info'))
    .map((chat) => world.chatView(me, chat.id));
    return {_: 'messages.chats', chats};
  },

  'channels.setDiscussionGroup'({broadcast, group}, context) {
    const {world, me, error} = context;
    const channel = channelOf(context, broadcast);
    const discussion = group._ === 'inputChannelEmpty' ? undefined : channelOf(context, group);
    if(!canAdminister(channel, me, 'change_info') || (discussion && !canAdminister(discussion, me, 'change_info'))) {
      throw error('CHAT_ADMIN_REQUIRED');
    }
    if(channel.linkedChatId === discussion?.id) throw error('LINK_NOT_MODIFIED');
    if(discussion?.hiddenPrehistory) throw error('MEGAGROUP_PREHISTORY_HIDDEN');
    const previous = world.chats.get(channel.linkedChatId);
    if(previous) {
      delete previous.linkedChatId;
      changed(context, previous);
    }
    channel.linkedChatId = discussion?.id;
    if(discussion) {
      discussion.linkedChatId = channel.id;
      changed(context, discussion);
    }
    changed(context, channel);
    return true;
  },

  'channels.editLocation'({channel, geo_point, address}, context) {
    const chat = channelOf(context, channel);
    if(chat.kind !== 'supergroup') throw context.error('MEGAGROUP_REQUIRED');
    if(!canAdminister(chat, context.me, 'change_info')) throw context.error('CHAT_ADMIN_REQUIRED');
    chat.location = geo_point._ === 'inputGeoPointEmpty' ? undefined : {
      _: 'channelLocation',
      address,
      geo_point: {_: 'geoPoint', lat: geo_point.lat, long: geo_point.long, access_hash: '0'}
    };
    changed(context, chat);
    return true;
  },

  'channels.updateColor'({channel, pFlags, color, background_emoji_id}, context) {
    const chat = channelOf(context, channel);
    chat[pFlags?.for_profile ? 'profileColor' : 'color'] = {_: 'peerColor', color, background_emoji_id};
    return context.server.updates(context.me, [changed(context, chat)]);
  },

  'channels.setStickers'({channel, stickerset}, context) {
    return setPack(context, channel, stickerset, 'stickerset');
  },

  'channels.setEmojiStickers'({channel, stickerset}, context) {
    return setPack(context, channel, stickerset, 'emojiset');
  }
};
