import { toastNew } from '@components/toast';
import backend from '@backend';
export default function handleCommunityChatJoinError(options) {
    switch (options.error.type) {
        case 'INVITE_REQUEST_SENT': {
            toastNew({
                langPackKey: options.isBroadcast ?
                    'Community.ChannelRequestSent' :
                    'Community.GroupRequestSent'
            });
            return true;
        }
        case 'USERS_TOO_MUCH':
        case 'GROUP_FULL': {
            toastNew({ langPackKey: 'Community.GroupFull' });
            return true;
        }
        case 'CHANNEL_PRIVATE':
        case 'CHANNEL_PUBLIC_GROUP_NA':
        case 'USER_BANNED_IN_CHANNEL':
        case 'ACCESS_DENIED': {
            toastNew({
                langPackKey: options.isBroadcast ?
                    'Community.ChannelNotAccessible' :
                    'Community.GroupNotAccessible'
            });
            if (options.communityId) {
                void Promise.resolve(backend.profile.getFull({peerId: options.communityId.toPeerId(true), fresh: true})).catch(() => { });
            }
            return true;
        }
        default:
            return false;
    }
}
