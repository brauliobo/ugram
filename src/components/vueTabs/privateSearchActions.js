import appImManager from '@lib/appImManager';
import showDatePickerPopup from '@components/popups/datePicker';
import {getAppSidebarRight} from '@components/sidebarRight/getAppSidebarRight';

export function createPrivateSearchActions() {
  return {
    async openDatePicker(onPick) {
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
      const appSidebarRight = await getAppSidebarRight();
      appSidebarRight.toggleSidebar(true);
    }
  };
}
