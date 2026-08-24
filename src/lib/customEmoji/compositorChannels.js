import compositorMessagePort from '@lib/customEmoji/compositorMessagePort';
import lottieMessagePort from '@lib/lottie/lottieMessagePort';
let compositorWorker;
const mintedDecodeChannels = new Set();
export const ensureCompositor = () => {
    if (compositorWorker) {
        return;
    }
    compositorWorker = new Worker(new URL('./compositor.worker.js', import.meta.url), { type: 'module' });
    compositorMessagePort.attachPort(compositorWorker);
};
export const ensureDecodeChannel = (workerId) => {
    ensureCompositor();
    if (mintedDecodeChannels.has(workerId)) {
        return;
    }
    mintedDecodeChannels.add(workerId);
    const channel = new MessageChannel();
    compositorMessagePort.invokeCompositorVoid('decodePort', { workerId }, [channel.port1]);
    lottieMessagePort.invokeLottieVoid(workerId, 'compositorPort', undefined, [channel.port2]);
};
