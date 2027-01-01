import { getSavedDialogs } from '@stores/dialogs';
import appDialogsManager from '@lib/appDialogsManager';
import { AutonomousDialogListBase } from '@components/autonomousDialogList/base';
import backend, {BACKEND_EVENTS} from '@backend';
export class AutonomousSavedDialogList extends AutonomousDialogListBase {
    constructor({ appDialogsManager }) {
        super({ appDialogsManager });
        // this.listenerSetter.add(rootScope)('dialog_flush', ({dialog}) => {
        //   if(!dialog) {
        //     return;
        //   }
        //   this.updateDialog(dialog);
        // });
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOGS_MULTIUPDATE, (dialogs) => {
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
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_DROP, (dialog) => {
            var _a;
            if (!backend.model.dialog.isSavedDialog(dialog)) {
                return;
            }
            this.deleteDialogByKey(this.getDialogKey(dialog));
            (_a = this.onAnyUpdate) === null || _a === void 0 ? void 0 : _a.call(this);
        }));
    }
    getRectFromForPlaceholder() {
        return appDialogsManager.chatsContainer;
    }
    getFilterId() {
        return backend.session.peekMyId();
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
        return backend.dialogs.get({
            peerId: element.dataset.peerId.toPeerId(),
            threadId: element.dataset.threadId.toPeerId()
        });
    }
}
