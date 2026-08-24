import { ButtonMenuSync } from '@components/buttonMenu';
import contextMenuController from '@helpers/contextMenuController';
import { getOverlayRoot } from '@helpers/appWindow';
import positionMenu from '@helpers/positionMenu';
export function createActiveSessionsContextMenu(onRequestTerminate) {
    let target;
    const menu = ButtonMenuSync({
        buttons: [{
                icon: 'stop',
                text: 'Terminate',
                onClick: () => {
                    if (target)
                        onRequestTerminate(target);
                }
            }]
    });
    menu.id = 'active-sessions-contextmenu';
    menu.classList.add('contextmenu');
    getOverlayRoot().append(menu);
    return {
        open(event, row) {
            if (!row.interactive)
                return;
            event.preventDefault();
            event.cancelBubble = true;
            target = row;
            positionMenu(event, menu);
            contextMenuController.openBtnMenu(menu);
        },
        dispose() {
            target = undefined;
            menu.remove();
            if (contextMenuController.isOpened())
                contextMenuController.close();
        }
    };
}
