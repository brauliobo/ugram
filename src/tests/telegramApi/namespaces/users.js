import {peerKey, peerUser} from '../world/entities';
import {getPeerSettings, isUserBlocked} from '../world/contacts';
import {userFullSettings} from '../world/settings';
import {botInfoView, getUserNoForwards} from '../world/groups';
import {userIdOf} from './messagesGroups';


export default {
  'users.getUsers'({id}, context) {
    return id.map((input) => context.world.userView(context.me, userIdOf(context, input)));
  },

  'users.getRequirementsToContact'({id}, context) {
    return (id || []).map((input) => {
      const user = context.world.users.get(userIdOf(context, input));
      if(user.requirementToContact) {
        return user.requirementToContact;
      }
      const starsAmount = user?.sendPaidMessagesStars ?? user?.starsPerMessage;
      return starsAmount ?
        {_: 'requirementToContactPaidMessages', stars_amount: starsAmount} :
        {_: 'requirementToContactEmpty'};
    });
  },

  'users.getSavedMusicByID'({id, documents}, context) {
    const user = context.world.users.get(userIdOf(context, id));
    const ids = new Set(documents.map((doc) => String(doc.id)));
    const matches = (user.savedMusicList ?? []).filter((doc) => ids.has(String(doc.id)));
    return {_: 'users.savedMusic', count: matches.length, documents: matches};
  },

  'users.getSavedMusic'({id, offset = 0, limit = 50}, context) {
    const userId = userIdOf(context, id);
    const user = context.world.users.get(userId);
    const list = user.savedMusicList || [];
    return {
      _: 'users.savedMusic',
      count: list.length,
      documents: list.slice(offset, offset + limit)
    };
  },

  'users.getFullUser'({id}, context) {
    const {world, me} = context;
    const userId = userIdOf(context, id);
    const user = world.users.get(userId);
    const viewer = world.users.get(me);
    const key = peerKey(peerUser(userId));
    const callable = !user.deleted && userId !== me && !user.bot && !user.support;
    const commonChatsCount = user.deleted ? 0 : world.commonChats(me, userId).length;
    const contactNote = viewer?.contactInfo?.get(userId)?.note;
    const botInfo = botInfoView(user);
    return {
      _: 'users.userFull',
      full_user: {
        _: 'userFull',
        pFlags: {
          ...(userId === me && user.sponsoredEnabled && {sponsored_enabled: true}),
          ...(callable && {phone_calls_available: true, video_calls_available: true}),
          ...(user.callsPrivate && {phone_calls_private: true}),
          ...(isUserBlocked(world, me, key) && {blocked: true}),
          ...(getUserNoForwards(world, me, userId).myEnabled && {noforwards_my_enabled: true}),
          ...(getUserNoForwards(world, me, userId).peerEnabled && {noforwards_peer_enabled: true}),
          ...(user.stargiftsAvailable && {display_gifts_button: true})
        },
        id: userId,
        ...(user.verification && {bot_verification: user.verification}),
        ...(user.about && {about: user.about}),
        settings: getPeerSettings(world, me, key),
        notify_settings: {_: 'peerNotifySettings', pFlags: {}},
        ...(user.photo && {profile_photo: user.photo}),
        ...(user.fallbackPhoto && {fallback_photo: user.fallbackPhoto}),
        ...userFullSettings(world, userId),
        theme: world.dialogState(me, peerUser(userId)).theme,
        wallpaper: world.dialogState(me, peerUser(userId)).wallpaper,
        ...(user.birthday && {birthday: user.birthday}),
        ...(contactNote && {note: contactNote}),
        ...(user.program && {starref_program: user.program}),
        ...(botInfo && {bot_info: botInfo}),
        ...(user.savedMusicList?.length && {saved_music: user.savedMusicList[0]}),
        ...(user.mainTab && {main_tab: user.mainTab}),
        ...(user.starsRating && {stars_rating: user.starsRating}),
        ...(user.savedGifts?.length && {stargifts_count: user.savedGifts.length}),
        ...(user.disallowedGifts && {disallowed_gifts: {_: 'disallowedGiftsSettings', pFlags: user.disallowedGifts}}),
        common_chats_count: commonChatsCount,
        ...(user.botGroupAdminRights && {bot_group_admin_rights: user.botGroupAdminRights}),
        ...(user.botBroadcastAdminRights && {bot_broadcast_admin_rights: user.botBroadcastAdminRights}),
        ...((user.sendPaidMessagesStars ?? user.starsPerMessage) && {send_paid_messages_stars: user.sendPaidMessagesStars ?? user.starsPerMessage})
      },
      chats: [],
      users: [world.userView(me, userId)]
    };
  }
};
