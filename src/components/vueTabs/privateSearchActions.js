import appImManager from '@lib/appImManager';

export function createPrivateSearchActions() {
  return {
    async openDatePicker(onPick) {
      const {default: showDatePickerPopup} = await import('@components/popups/datePicker');
      showDatePickerPopup({initDate: new Date(), onPick});
    },
    openMessage(row, query) {
      return appImManager.setPeer({
        peerId: row.openPeerId,
        lastMsgId: row.mid,
        threadId: row.threadId || undefined,
        highlight: query.trim() ? {type: 'search', query: query.trim()} : undefined
      });
    },
    async openSidebar() {
      const {default: appSidebarRight} = await import('@components/sidebarRight');
      appSidebarRight.toggleSidebar(true);
    }
  };
}
