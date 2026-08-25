import appSidebarRight from '@components/sidebarRight';
import AppPollResultsTab from '@components/sidebarRight/tabs/pollResults';

export default function openPollResults(message) {
  if(!appSidebarRight.isTabExists(AppPollResultsTab)) {
    appSidebarRight.createTab(AppPollResultsTab).open(message);
    return;
  }
  appSidebarRight.toggleSidebar(true);
}
