import {ButtonMenuSync} from '@components/buttonMenu';
import contextMenuController from '@helpers/contextMenuController';
import {getOverlayRoot} from '@helpers/appWindow';
import positionMenu from '@helpers/positionMenu';
import type {ActiveSessionRow} from '@components/vueTabs/activeSessionsModel';

export function createActiveSessionsContextMenu(onRequestTerminate: (row: ActiveSessionRow) => void) {
  let target: ActiveSessionRow | undefined;
  const menu = ButtonMenuSync({
    buttons: [{
      icon: 'stop',
      text: 'Terminate',
      onClick: () => {
        if(target) onRequestTerminate(target);
      }
    }]
  });
  menu.id = 'active-sessions-contextmenu';
  menu.classList.add('contextmenu');
  getOverlayRoot().append(menu);

  return {
    open(event: MouseEvent, row: ActiveSessionRow) {
      if(!row.interactive) return;

      event.preventDefault();
      event.cancelBubble = true;
      target = row;
      positionMenu(event, menu);
      contextMenuController.openBtnMenu(menu);
    },

    dispose() {
      target = undefined;
      menu.remove();
      if(contextMenuController.isOpened()) contextMenuController.close();
    }
  };
}
