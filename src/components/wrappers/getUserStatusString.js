import { formatFullSentTimeRaw } from '@helpers/date';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import { i18n } from '@lib/langPack';
import backend from '@backend';
import { PeerStatusKind, SpecialPeerKind } from '@backend/model';
export default function getUserStatusString(user) {
    if (!user) {
        return document.createElement('span');
    }
    if (backend.model.peer.isEmpty(user) || backend.model.peer.isDeleted(user)) {
        return i18n('ALongTimeAgo');
    }
    let key;
    let args;
    switch (backend.model.peer.specialKind(user.id.toPeerId())) {
        case SpecialPeerKind.REPLIES:
            key = 'Peer.RepliesNotifications';
            break;
        case SpecialPeerKind.SERVICE:
            key = 'Peer.ServiceNotifications';
            break;
        default: {
            if (backend.model.peer.isBot(user)) {
                const activeUsers = backend.model.peer.botActiveUsers(user);
                if (activeUsers === undefined) {
                    key = 'Bot';
                    break;
                }
                key = 'BotUsers';
                args = [numberThousandSplitter(activeUsers)];
                break;
            }
            if (backend.model.peer.isSupport(user)) {
                key = 'SupportStatus';
                break;
            }
            switch (backend.model.peer.statusKind(user.status)) {
                case PeerStatusKind.RECENTLY: {
                    key = 'Lately';
                    break;
                }
                case PeerStatusKind.LAST_WEEK: {
                    key = 'WithinAWeek';
                    break;
                }
                case PeerStatusKind.LAST_MONTH: {
                    key = 'WithinAMonth';
                    break;
                }
                case PeerStatusKind.OFFLINE: {
                    const date = backend.model.peer.lastSeenAt(user);
                    const today = new Date();
                    const now = today.getTime() / 1000 | 0;
                    const diff = now - date;
                    if (diff < 60) {
                        key = 'Peer.Status.justNow';
                    }
                    else if (diff < 3600) {
                        key = 'Peer.Status.minAgo';
                        const c = diff / 60 | 0;
                        args = [c];
                    }
                    else if (diff < 86400 && today.getDate() === new Date(date * 1000).getDate()) {
                        key = 'LastSeen.HoursAgo';
                        const c = diff / 3600 | 0;
                        args = [c];
                    }
                    else {
                        key = 'Peer.Status.LastSeenAt';
                        const { dateEl, timeEl } = formatFullSentTimeRaw(date);
                        args = [dateEl, timeEl];
                    }
                    break;
                }
                case PeerStatusKind.ONLINE: {
                    key = 'Online';
                    break;
                }
                default: {
                    key = 'ALongTimeAgo';
                    break;
                }
            }
            break;
        }
    }
    return i18n(key, args);
}
