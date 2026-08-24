import { MOUNT_CLASS_TO } from '@config/debug';
import SuperMessagePort from '@lib/superMessagePort';
export default class MTProtoMessagePort extends SuperMessagePort {
    constructor(isMaster = true) {
        super('MTPROTO');
        MTProtoMessagePort.INSTANCE = this;
        if (isMaster)
            MTProtoMessagePort.MASTER_INSTANCE = this;
        else
            MTProtoMessagePort.NON_MASTER_INSTANCE = this;
        MOUNT_CLASS_TO && (MOUNT_CLASS_TO.mtprotoMessagePort = this);
    }
    static getInstance() {
        return this.INSTANCE;
    }
    static getMasterInstance() {
        return this.MASTER_INSTANCE;
    }
    static getNonMasterInstance() {
        return this.NON_MASTER_INSTANCE;
    }
}
