import SuperMessagePort from '@lib/superMessagePort';
import { MOUNT_CLASS_TO } from '@config/debug';
export class EmojiCompositorMessagePort extends SuperMessagePort {
    constructor() {
        super('EMOJI-COMPOSITOR');
    }
    invokeCompositorVoid(method, payload, transfer) {
        this.invokeVoidAs(method, payload, undefined, transfer);
    }
    // awaitable variant: resolves once the worker's handler has run (e.g. presentSticker blitted the frame)
    invokeCompositor(method, payload, transfer) {
        return this.invokeAs(method, payload, undefined, transfer);
    }
}
const compositorMessagePort = new EmojiCompositorMessagePort();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.compositorMessagePort = compositorMessagePort);
export default compositorMessagePort;
