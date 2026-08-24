import hasBotAdminRights from '@appManagers/utils/bots/hasBotAdminRights';
export default function getBotAddToChatScope(link, requestedRights) {
    if (link.startgroup !== undefined) {
        return hasBotAdminRights(requestedRights) ? 'groupAdmin' : 'all';
    }
    if (link.startchannel !== undefined) {
        return 'channelAdmin';
    }
}
