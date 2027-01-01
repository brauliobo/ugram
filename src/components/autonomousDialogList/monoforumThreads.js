var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
import { readLocalDialogsPage } from '@components/autonomousDialogList/localDialogsPage';
import { getMonoforumDialogs } from '@stores/dialogs';
import { AutonomousDialogListBase } from '@components/autonomousDialogList/base';
import backend, {BACKEND_EVENTS} from '@backend';
export class AutonomousMonoforumThreadList extends AutonomousDialogListBase {
    constructor(_a) {
        var { peerId } = _a, args = __rest(_a, ["peerId"]);
        super(args);
        this.peerId = peerId;
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.MONOFORUM_DIALOGS_UPDATE, ({ dialogs }) => {
            dialogs.filter(dialog => dialog.parentPeerId === this.peerId).forEach(dialog => this.updateDialog(dialog));
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.MONOFORUM_DRAFT_UPDATE, ({ dialog }) => {
            if (dialog.parentPeerId !== this.peerId)
                return;
            this.updateDialog(dialog);
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.MONOFORUM_DIALOGS_DROP, ({ parentPeerId, ids }) => {
            var _a;
            if (parentPeerId !== this.peerId)
                return;
            ids.forEach(id => this.deleteDialogByKey(id));
            if (!this.sortedList.itemsLength())
                (_a = this.onEmpty) === null || _a === void 0 ? void 0 : _a.call(this);
        }));
    }
    getFilterId() {
        return this.peerId;
    }
    getLocalDialogs() {
        return getMonoforumDialogs(this.peerId);
    }
    getDialogKey(dialog) {
        return dialog === null || dialog === void 0 ? void 0 : dialog.peerId;
    }
    dialogsFetcher(offsetIndex, limit) {
        const local = readLocalDialogsPage(this.getLocalDialogs(), {indexKey: this.indexKey, limit, offsetIndex});
        if(local?.dialogs.length) {
            void backend.monoforums.getDialogs({ parentPeerId: this.peerId, limit, cursor: offsetIndex });
            return local;
        }
        return backend.monoforums.getDialogs({ parentPeerId: this.peerId, limit, cursor: offsetIndex });
    }
}
