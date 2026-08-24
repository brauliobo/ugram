var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createSignal, onCleanup } from 'solid-js';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import { i18n } from '@lib/langPack';
import { hideToast, toast } from '@components/toast';
function getRequestSuccessKey(reject) {
    return reject ?
        'Community.RequestDeclined' :
        'Community.RequestAdded';
}
function createUndoToast(action, undo) {
    const content = document.createElement('span');
    const undoLink = document.createElement('a');
    undoLink.href = '#';
    undoLink.append(i18n('Undo'));
    undoLink.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        undo();
    });
    content.append(i18n(getRequestSuccessKey(action.reject)), ' ', undoLink);
    return content;
}
export default function createCommunityPendingRequestActions(options) {
    const [stagedPeerIds, setStagedPeerIds] = createSignal(new Set());
    const commits = new Set();
    let activeAction;
    let disposed = false;
    const setStaged = (peerId, staged) => {
        if (disposed) {
            return;
        }
        setStagedPeerIds((current) => {
            const next = new Set(current);
            if (staged) {
                next.add(peerId);
            }
            else {
                next.delete(peerId);
            }
            return next;
        });
    };
    const commit = (action) => {
        if (action.canceled || action.committed) {
            return Promise.resolve();
        }
        action.committed = true;
        if (activeAction === action) {
            activeAction = undefined;
        }
        const promise = options.apply(action.request, action.reject)
            .catch((error) => options.onError(error, action.request))
            .then(() => { })
            .finally(() => {
            commits.delete(promise);
            setStaged(action.peerId, false);
        });
        commits.add(promise);
        return promise;
    };
    const undo = (action) => {
        if (action.committed) {
            return;
        }
        action.canceled = true;
        if (activeAction === action) {
            activeAction = undefined;
        }
        setStaged(action.peerId, false);
        hideToast();
    };
    const stage = (request, reject) => {
        const peerId = getPeerId(request.peer);
        if (stagedPeerIds().has(peerId)) {
            return;
        }
        if (activeAction) {
            void commit(activeAction);
        }
        const action = {
            peerId,
            request,
            reject,
            canceled: false,
            committed: false
        };
        activeAction = action;
        setStaged(peerId, true);
        toast(createUndoToast(action, () => undo(action)), () => void commit(action), 3000);
    };
    const flush = () => __awaiter(this, void 0, void 0, function* () {
        if (activeAction) {
            void commit(activeAction);
        }
        yield Promise.all([...commits]);
    });
    onCleanup(() => {
        void flush();
        disposed = true;
    });
    return {
        stage,
        flush,
        stagedPeerIds
    };
}
