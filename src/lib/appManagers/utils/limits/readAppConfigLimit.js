export const APP_CONFIG_LIMIT_KEYS = {
  pin: ['dialogs_pinned_limit_default', 'dialogs_pinned_limit_premium'],
  folderPin: ['dialogs_folder_pinned_limit_default', 'dialogs_folder_pinned_limit_premium'],
  folders: ['dialog_filters_limit_default', 'dialog_filters_limit_premium'],
  favedStickers: ['stickers_faved_limit_default', 'stickers_faved_limit_premium'],
  reactions: ['reactions_user_max_default', 'reactions_user_max_premium'],
  bio: ['about_length_limit_default', 'about_length_limit_premium'],
  topicPin: 'topics_pinned_limit',
  caption: ['caption_length_limit_default', 'caption_length_limit_premium'],
  chatlistInvites: ['chatlist_invites_limit_default', 'chatlist_invites_limit_premium'],
  chatlistsJoined: ['chatlists_joined_limit_default', 'chatlists_joined_limit_premium'],
  channels: ['channels_limit_default', 'channels_limit_premium'],
  links: ['channels_public_limit_default', 'channels_public_limit_premium'],
  gifs: ['saved_gifs_limit_default', 'saved_gifs_limit_premium'],
  folderPeers: ['dialog_filters_chats_limit_default', 'dialog_filters_chats_limit_premium'],
  uploadFileParts: ['upload_max_fileparts_default', 'upload_max_fileparts_premium'],
  recommendedChannels: ['recommended_channels_limit_default', 'recommended_channels_limit_premium'],
  savedPin: ['saved_dialogs_pinned_limit_default', 'saved_dialogs_pinned_limit_premium'],
  aiTonesSaved: ['aicompose_tone_saved_limit_default', 'aicompose_tone_saved_limit_premium']
};

export default function readAppConfigLimit(appConfig, type, isPremium) {
  const keys = APP_CONFIG_LIMIT_KEYS[type];
  if(!keys || !appConfig) return;
  return appConfig[Array.isArray(keys) ? keys[isPremium ? 1 : 0] : keys];
}
