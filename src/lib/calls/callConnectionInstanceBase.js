import safeAssign from '@helpers/object/safeAssign';
import { logger } from '@lib/logger';
import createDataChannel from '@lib/calls/helpers/createDataChannel';
import createPeerConnection from '@lib/calls/helpers/createPeerConnection';
import LocalConferenceDescription from '@lib/calls/localConferenceDescription';
export default class CallConnectionInstanceBase {
    constructor(options) {
        var _a;
        safeAssign(this, options);
        if (!this.log) {
            this.log = ((_a = this.connection) === null || _a === void 0 ? void 0 : _a.log) || logger('CALL-CONNECTION-BASE');
        }
        this.sources = {};
    }
    createPeerConnection(config) {
        return this.connection || (this.connection = createPeerConnection(config, this.log.bindPrefix('connection')).connection);
    }
    createDataChannel(dict) {
        return this.dataChannel || (this.dataChannel = createDataChannel(this.connection, dict, this.log.bindPrefix('data')));
    }
    createDescription() {
        return this.description || (this.description = new LocalConferenceDescription(this.connection));
    }
    appendStreamToConference(onSenderCreated) {
        return this.streamManager.appendToConference(this.description, onSenderCreated);
    }
    closeConnection() {
        const { connection } = this;
        if (!connection) {
            return;
        }
        try {
            connection.log('close');
            connection.close();
        }
        catch (e) {
            this.log.error(e);
        }
    }
    closeConnectionAndStream(stopStream) {
        this.closeConnection();
        stopStream && this.streamManager.stop();
    }
    negotiate() {
        const promise = this.negotiating;
        if (promise) {
            return promise;
        }
        return this.negotiating = this.negotiateInternal().finally(() => {
            this.negotiating = undefined;
        });
    }
    sendDataChannelData(data) {
        if (this.dataChannel.readyState !== 'open') {
            return;
        }
        this.dataChannel.send(JSON.stringify(data));
    }
}
