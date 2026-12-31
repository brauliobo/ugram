import { getSavedDialogs } from '@stores/dialogs';
import appDialogsManager from '@lib/appDialogsManager';
import { isSavedDialog } from '@appManagers/utils/dialogs/isDialog';
import rootScope from '@lib/rootScope';
import { AutonomousDialogListBase } from '@components/autonomousDialogList/base';
import backend from '@backend';
export class AutonomousSavedDialogList extends AutonomousDialogListBase {
    constructor({ appDialogsManager }) {
        super({ appDialogsManager });
        // this.listenerSetter.add(rootScope)('dialog_flush', ({dialog}) => {
        //   if(!dialog) {
        //     return;
        //   }
        //   this.updateDialog(dialog);
        // });
        this.listenerSetter.add(rootScope)('dialogs_multiupdate', (dialogs) => {
            var _a;
            let hasAnyUpdate = false;
            for (const [peerId, { saved }] of dialogs) {
                saved === null || saved === void 0 ? void 0 : saved.forEach((dialog) => {
                    hasAnyUpdate = true;
                    this.updateDialog(dialog);
                });
            }
            if (hasAnyUpdate) {
                (_a = this.onAnyUpdate) === null || _a === void 0 ? void 0 : _a.call(this);
            }
        });
        this.listenerSetter.add(rootScope)('dialog_drop', (dialog) => {
            var _a;
            if (!isSavedDialog(dialog)) {
                return;
            }
            this.deleteDialogByKey(this.getDialogKey(dialog));
            (_a = this.onAnyUpdate) === null || _a === void 0 ? void 0 : _a.call(this);
        });
    }
    getRectFromForPlaceholder() {
        return appDialogsManager.chatsContainer;
    }
    getFilterId() {
        return rootScope.myId;
    }
    getLocalDialogs() {
        return getSavedDialogs();
    }
    getDialogKey(dialog) {
        return dialog.savedPeerId;
    }
    getDialogKeyFromElement(element) {
        return +element.dataset.peerId;
    }
    getDialogFromElement(element) {
        return backend.dialogs.getAnyDialog(element.dataset.peerId.toPeerId(), element.dataset.threadId.toPeerId());
    }
}
