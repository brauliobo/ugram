export function createSettingsOverviewProfileActions(options) {
  const openEdit = options.openEdit;
  const openQr = options.openQr || (async(intent) => {
    const {default: showMyQrCodePopup} = await import('@components/popups/myQrCode');
    return showMyQrCodePopup(intent.peerId);
  });
  const openLogout = options.openLogout || (async() => {
    const {default: showLogOutPopup} = await import('@components/popups/logOut');
    return showLogOutPopup();
  });

  return {
    edit(intent, snapshot) {
      return openEdit(intent, snapshot);
    },
    async music({peerId}) {
      const {openSavedMusic} = await import('@components/sidebarRight/tabs/savedMusic');
      const {getAppSidebarRight} = await import('@components/sidebarRight/getAppSidebarRight');
      return openSavedMusic(await getAppSidebarRight(), peerId);
    },
    logout(intent, snapshot) {
      return openLogout(intent, snapshot);
    },
    qr(intent, snapshot) {
      return openQr(intent, snapshot);
    }
  };
}
