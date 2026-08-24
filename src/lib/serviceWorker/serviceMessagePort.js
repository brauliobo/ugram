import SuperMessagePort from '@lib/superMessagePort';
import { MOUNT_CLASS_TO } from '@config/debug';
export default class ServiceMessagePort extends SuperMessagePort {
    constructor() {
        super('SERVICE');
        MOUNT_CLASS_TO && (MOUNT_CLASS_TO.serviceMessagePort = this);
    }
}
