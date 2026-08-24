var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { NULL_PEER_ID } from '@appManagers/constants';
import EventListenerBase from '@helpers/eventListenerBase';
import { MOUNT_CLASS_TO } from '@config/debug';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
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
            (() => __awaiter(this, void 0, void 0, function* () {
                const accountNumber = this.managers ? yield this.managers.apiManager.getAccountNumber() : undefined;
                MTProtoMessagePort.getInstance().invokeVoid('event', {
                    name: e,
                    args,
                    accountNumber
                });
            }))();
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
MOUNT_CLASS_TO.rootScope = rootScope;
export default rootScope;
