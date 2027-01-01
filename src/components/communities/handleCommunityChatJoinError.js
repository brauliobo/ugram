import {BackendErrorKind} from '@backend/model';
import { toastNew } from '@components/toast';
import backend from '@backend';
export default function handleCommunityChatJoinError(options) {
    switch(backend.model.error.kind(options.error)) {
        case BackendErrorKind.INVITE_PENDING: {
            toastNew({
                langPackKey: options.isBroadcast ?
                    'Community.ChannelRequestSent' :
                    'Community.GroupRequestSent'
            });
            return true;
        }
        case BackendErrorKind.MEMBER_LIMIT: {
            toastNew({ langPackKey: 'Community.GroupFull' });
            return true;
        }
        case BackendErrorKind.INACCESSIBLE: {
            toastNew({
                langPackKey: options.isBroadcast ?
                    'Community.ChannelNotAccessible' :
                    'Community.GroupNotAccessible'
            });
            if (options.communityId) {
                void backend.profile.getFull({peerId: options.communityId.toPeerId(true), fresh: true}).catch(console.error);
            }
            return true;
        }
        default:
            return false;
    }
}
