import {ChatRight} from '@backend/model';

const adminRightToI18n = {
  [ChatRight.OTHER]: () => 'AdminRights.Other',
  [ChatRight.MANAGE_CALL]: () => 'Channel.EditAdmin.ManageCalls',
  [ChatRight.MANAGE_DIRECT_MESSAGES]: () => 'Channel.EditAdmin.ManageDirectMessages',
  [ChatRight.MANAGE_LINKED_PEERS]: () => 'AdminRights.Other',
  [ChatRight.CHANGE_INFO]: ({isBroadcast}) => isBroadcast ? 'EditAdminChangeChannelInfo' : 'EditAdminChangeGroupInfo',
  [ChatRight.POST_MESSAGES]: () => 'EditAdminPostMessages',
  [ChatRight.EDIT_MESSAGES]: () => 'EditAdminEditMessages',
  [ChatRight.DELETE_MESSAGES]: ({isBroadcast}) => isBroadcast ? 'EditAdminDeleteMessages' : 'EditAdminGroupDeleteMessages',
  [ChatRight.BAN_USERS]: () => 'EditAdminBanUsers',
  [ChatRight.PIN_MESSAGES]: () => 'EditAdminPinMessages',
  [ChatRight.ADD_ADMINS]: () => 'EditAdminAddAdmins',
  [ChatRight.ANONYMOUS]: () => 'EditAdminSendAnonymously',
  [ChatRight.MANAGE_TOPICS]: () => 'ManageTopicsPermission',
  [ChatRight.MANAGE_RANKS]: () => 'AdminRights.Other',
  [ChatRight.INVITE_USERS]: ({isBroadcast}) => isBroadcast ?
    'Channel.EditAdmin.PermissionInviteSubscribers' :
    'EditAdminAddUsersViaLink',
  [ChatRight.POST_STORIES]: () => 'AdminRights.PostStories',
  [ChatRight.EDIT_STORIES]: () => 'AdminRights.EditStories',
  [ChatRight.DELETE_STORIES]: () => 'AdminRights.DeleteStories'
};

export function resolveAdminRightFlagI18n(flag, args) {
  const resolver = adminRightToI18n[flag];
  return resolver(args);
}
