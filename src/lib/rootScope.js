import { NULL_PEER_ID } from '@appManagers/constants';
import EventListenerBase from '@helpers/eventListenerBase';
import { MOUNT_CLASS_TO } from '@config/debug';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import {connectHostEvents} from '@/host/events';
import {setHostOperations} from '@/host/runtime';
import createHostOperations from '@/backends/telegram/hostOperations';
import {setTelegramRootScope} from '@/backends/telegram/transport';
export class RootScope extends EventListenerBase {
    constructor() {
        super();
        this.myId = NULL_PEER_ID;
        this.connectionStatus = {};
        this.premium = false;
        this.addEventListener('user_auth', ({ id }) => {
            this.myId = id.toPeerId();
        });
        this.addEventListener('premium_toggle_private', ({ isNew, isPremium }) => {
            this.premium = isPremium;
            if (!isNew) { // * only on change
                this.dispatchEventSingle('premium_toggle', isPremium);
            }
        });
        this.addEventListener('connection_status_change', (status) => {
            this.connectionStatus[status.name] = status;
        });
        this.dispatchEvent = (e, ...args) => {
            super.dispatchEvent(e, ...args);
            (async () => {
                const port = MTProtoMessagePort.getInstance();
                if(!port) {
                    return;
                }
                const accountNumber = this.managers ? await this.managers.apiManager.getAccountNumber() : undefined;
                port.invokeVoid('event', {
                    name: e,
                    args,
                    accountNumber
                });
            })();
        };
    }
    getConnectionStatus() {
        return this.connectionStatus;
    }
    getPremium() {
        return this.premium;
    }
    getMyId() {
        return this.myId;
    }
    dispatchEventSingle(name, ...args) {
        super.dispatchEvent(name, ...args);
    }
}
const rootScope = new RootScope();
setHostOperations(createHostOperations(rootScope));
connectHostEvents(rootScope);
setTelegramRootScope(rootScope);
MOUNT_CLASS_TO.rootScope = rootScope;
export default rootScope;
