import {ChatRight} from '@backend/model';

export const participantRightsMap = {
  [ChatRight.SEND_TEXT]: 'UserRestrictionsSend',
  [ChatRight.SEND_MEDIA]: 'UserRestrictionsSendMedia',
  [ChatRight.INVITE_USERS]: 'UserRestrictionsInviteUsers',
  [ChatRight.PIN_MESSAGES]: 'UserRestrictionsPinMessages',
  [ChatRight.MANAGE_TOPICS]: 'CreateTopicsPermission',
  [ChatRight.CHANGE_INFO]: 'UserRestrictionsChangeInfo',
  [ChatRight.SEND_PHOTOS]: 'UserRestrictionsSendPhotos',
  [ChatRight.SEND_VIDEOS]: 'UserRestrictionsSendVideos',
  [ChatRight.SEND_STICKERS]: 'UserRestrictionsSendStickersOnly',
  [ChatRight.SEND_GIFS]: 'UserRestrictionsSendGIFsOnly',
  [ChatRight.SEND_AUDIOS]: 'UserRestrictionsSendMusic',
  [ChatRight.SEND_DOCUMENTS]: 'UserRestrictionsSendFiles',
  [ChatRight.SEND_VOICES]: 'UserRestrictionsSendVoices',
  [ChatRight.SEND_ROUND_VIDEOS]: 'UserRestrictionsSendRound',
  [ChatRight.EMBED_LINKS]: 'UserRestrictionsEmbedLinks',
  [ChatRight.SEND_POLLS]: 'UserRestrictionsSendPolls',
  [ChatRight.EDIT_RANK]: null,
  [ChatRight.VIEW_MESSAGES]: null,
  [ChatRight.SEND_MESSAGES]: null,
  [ChatRight.SEND_GAMES]: null,
  [ChatRight.SEND_INLINE]: null,
  [ChatRight.SEND_REACTIONS]: null,
  [ChatRight.MANAGE_LINKED_PEERS]: null
};
