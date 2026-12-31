/** The auto-download switch kept in the client settings, the same for every provider. */
export default Object.freeze({
  isAutoDownloadDisabled: (settings) => !!settings?.pFlags?.disabled,
  setAutoDownloadDisabled: (settings, disabled) => {
    const next = structuredClone(settings);
    next.pFlags ??= {};
    if(disabled) {
      next.pFlags.disabled = true;
    } else {
      delete next.pFlags.disabled;
    }
    return next;
  }
});
