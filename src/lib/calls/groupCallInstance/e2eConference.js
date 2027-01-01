export const e2eConferenceMethods = {
  attachFrameCrypto(frameCrypto) {
    this.e2e = !!frameCrypto;
    this.frameCrypto = frameCrypto;
    if(!frameCrypto) {
      return;
    }
    this.e2eStatus = frameCrypto.getStatus?.();
    this.unsubFrameCryptoStatus = frameCrypto.onStatus((status) => {
      this.e2eStatus = status;
      this.dispatchEvent('e2eStatus', status);
    });
    this.unsubFrameCryptoFailed = frameCrypto.onFailed(() => {
      this.hangUp(true);
    });
  },

  attachE2eSendTransform(sender, kind, channel = 'main') {
    this.frameCrypto?.attachSendTransform(sender, kind, channel);
  },

  attachE2eRecvTransform(receiver, kind) {
    this.frameCrypto?.attachRecvTransform(receiver, kind);
  },

  reportMediaTransportStall(details) {
    this.log.error(
      'CONFERENCE BUG — media transport stalled — ICE connected but DTLS did not complete (no audio/video)',
      details
    );
  }
};
