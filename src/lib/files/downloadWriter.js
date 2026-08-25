import appManagersManager from '@appManagers/appManagersManager';
export default class DownloadWriter {
    constructor(serviceMessagePort, downloadId) {
        this.serviceMessagePort = serviceMessagePort;
        this.downloadId = downloadId;
        this.serviceMessagePort = appManagersManager.getServiceMessagePort();
    }
    async write(part, offset) {
        return this.serviceMessagePort.invoke('downloadChunk', {
            id: this.downloadId,
            chunk: part
        });

    }
    finalize(saveToStorage) {
        return this.serviceMessagePort.invoke('downloadFinalize', this.downloadId).then(() => undefined);
    }
}
