export function createTabBridge(tab, extra) {
  const bridge = {
    header: tab.header,
    close: () => tab.close(),
    setConfirmationGuard: (guard) => {
      tab.isConfirmationNeededOnClose = guard;
    }
  };
  return extra ? Object.assign(bridge, extra) : bridge;
}
