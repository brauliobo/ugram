import ctx from '@environment/ctx';
export default function listenMessagePort(messagePort, onConnect, onDisconnect) {
    const attachPort = (listenPort, sendPort) => {
        messagePort.attachListenPort(listenPort);
        sendPort && messagePort.attachSendPort(sendPort);
        onConnect === null || onConnect === void 0 ? void 0 : onConnect(listenPort);
    };
    messagePort.setOnPortDisconnect(onDisconnect);
    if (typeof (SharedWorkerGlobalScope) !== 'undefined') {
        ctx.addEventListener('connect', (e) => attachPort(e.source, e.source));
    }
    else if (typeof (ServiceWorkerGlobalScope) !== 'undefined') {
        attachPort(ctx, null);
    }
    else {
        attachPort(ctx, ctx);
    }
}
