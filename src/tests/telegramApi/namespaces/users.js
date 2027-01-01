import {peerKey, peerUser} from '../world/entities';
import {getPeerSettings, isUserBlocked} from '../world/contacts';
import {getUserNoForwards} from '../world/groups';

function userOf({world, me, error}, input) {
  return world.peerFromInput(me, input, error).user_id;
}

export default {
  'users.getUsers'({id}, context) {
    return id.map((input) => context.world.userView(context.me, userOf(context, input)));
  },

  'users.getFullUser'({id}, context) {
    const {world, me} = context;
    const userId = userOf(context, id);
    const user = world.users.get(userId);
    const callable = userId !== me && !user.bot;
    const key = peerKey(peerUser(userId));
    return {
      _: 'users.userFull',
      full_user: {
        _: 'userFull',
        pFlags: {
          ...(callable && {phone_calls_available: true, video_calls_available: true}),
          ...(user.callsPrivate && {phone_calls_private: true}),
          ...(isUserBlocked(world, me, key) && {blocked: true}),
          ...(getUserNoForwards(world, me, userId).myEnabled && {noforwards_my_enabled: true}),
          ...(getUserNoForwards(world, me, userId).peerEnabled && {noforwards_peer_enabled: true})
        },
        id: userId,
        settings: getPeerSettings(world, me, key),
        notify_settings: {_: 'peerNotifySettings', pFlags: {}},
        ...(user.photo && {profile_photo: user.photo}),
        ...(user.botMenuButton && {
          bot_info: {
            _: 'botInfo',
            pFlags: {},
            user_id: userId,
            menu_button: {
              _: 'botMenuButton',
              text: user.botMenuButton.text,
              url: user.botMenuButton.url
            }
          }
        }),
        ...(user.savedGifts?.length && {stargifts_count: user.savedGifts.length}),
        ...(user.disallowedGifts && {disallowed_gifts: {_: 'disallowedGiftsSettings', pFlags: user.disallowedGifts}}),
        ...(user.starsPerMessage && {send_paid_messages_stars: user.starsPerMessage}),
        common_chats_count: 0,
        ...(user.botGroupAdminRights && {bot_group_admin_rights: user.botGroupAdminRights}),
        ...(user.botBroadcastAdminRights && {bot_broadcast_admin_rights: user.botBroadcastAdminRights}),
        ...(user.sendPaidMessagesStars && {send_paid_messages_stars: user.sendPaidMessagesStars})
      },
      chats: [],
      users: [world.userView(me, userId)]
    };
  },

  'users.getRequirementsToContact'({id}, {world, me, error}) {
    return (id || []).map((input) => {
      const user = world.users.get(userOf({world, me, error}, input));
      const starsAmount = user?.sendPaidMessagesStars ?? user?.starsPerMessage;
      if(starsAmount) {
        return {_: 'requirementToContactPaidMessages', stars_amount: starsAmount};
      }
      return {_: 'requirementToContactEmpty'};
    });
  }
};
