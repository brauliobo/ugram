import {
  MESSAGES_ALBUM_MAX_SIZE,
  SERVER_IMAGE_MIME_TYPES,
  SUGGESTED_POST_DEFAULT_STARS_COMMISSION,
  SUGGESTED_POST_WAIT_FOR_REWARD_HOURS,
  TOPIC_COLORS
} from '@backend/constants';
import readAppConfigLimit from './readAppConfigLimit';

const FILE_PART_SIZE = 512 * 1024;

const APP_CONFIG_TYPES = Object.freeze({
  bioLength: 'bio',
  captionLength: 'caption',
  chatsPerFolder: 'folderPeers',
  favoriteStickers: 'favedStickers',
  folderInviteLinks: 'chatlistInvites',
  folders: 'folders',
  joinedChannels: 'channels',
  joinedSharedFolders: 'chatlistsJoined',
  pinnedDialogs: 'pin',
  pinnedDialogsInFolder: 'folderPin',
  pinnedSavedDialogs: 'savedPin',
  pinnedTopics: 'topicPin',
  publicLinks: 'links',
  reactionsPerMessage: 'reactions',
  savedGifs: 'gifs',
  similarChannels: 'recommendedChannels'
});

/** The limits of the `session.getLimits` contract, read from Telegram's two configs. */
export default function readLimits(appConfig, config, isPremium) {
  const read = (type) => readAppConfigLimit(appConfig, type, isPremium);
  const commission = appConfig.stars_suggested_post_commission_permille || SUGGESTED_POST_DEFAULT_STARS_COMMISSION;
  return {
    ...Object.fromEntries(Object.entries(APP_CONFIG_TYPES).map(([name, type]) => [name, read(type)])),
    albumSize:                   MESSAGES_ALBUM_MAX_SIZE,
    fileSize:                    read('uploadFileParts') * FILE_PART_SIZE,
    messageLength:               config.message_length_max,
    photoMimeTypes:              [...SERVER_IMAGE_MIME_TYPES],
    suggestedPostRewardHours:    SUGGESTED_POST_WAIT_FOR_REWARD_HOURS,
    suggestedPostStarsCommission: commission / 1000,
    topicColors:                 TOPIC_COLORS
  };
}
