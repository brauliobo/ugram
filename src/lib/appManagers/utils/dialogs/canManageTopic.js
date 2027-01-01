import hasRights from '@appManagers/utils/chats/hasRights';

export default function canManageTopic(topic, peer) {
  return !!topic && !!(topic.pFlags.my || peer?.pFlags.bot_forum_view ||
    (peer?.admin_rights && hasRights(peer, 'manage_topics')));
}
