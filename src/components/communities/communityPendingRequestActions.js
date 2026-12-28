import {getCurrentScope, onScopeDispose, ref} from 'vue';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {i18n} from '@lib/langPack';
import {hideToast, toast} from '@components/toast';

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
  const stagedPeerIdsRef = ref(new Set());
  const commits = new Set();
  let activeAction;
  let disposed = false;

  const setStaged = (peerId, staged) => {
    if(disposed) {
      return;
    }
    const next = new Set(stagedPeerIdsRef.value);
    if(staged) {
      next.add(peerId);
    } else {
      next.delete(peerId);
    }
    stagedPeerIdsRef.value = next;
  };

  const commit = (action) => {
    if(action.canceled || action.committed) {
      return Promise.resolve();
    }
    action.committed = true;
    if(activeAction === action) {
      activeAction = undefined;
    }
    const promise = options.apply(action.request, action.reject)
      .catch((error) => options.onError(error, action.request))
      .then(() => {})
      .finally(() => {
        commits.delete(promise);
        setStaged(action.peerId, false);
      });
    commits.add(promise);
    return promise;
  };

  const undo = (action) => {
    if(action.committed) {
      return;
    }
    action.canceled = true;
    if(activeAction === action) {
      activeAction = undefined;
    }
    setStaged(action.peerId, false);
    hideToast();
  };

  const stage = (request, reject) => {
    const peerId = getPeerId(request.peer);
    if(stagedPeerIdsRef.value.has(peerId)) {
      return;
    }
    if(activeAction) {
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

  const flush = async() => {
    if(activeAction) {
      void commit(activeAction);
    }
    await Promise.all([...commits]);
  };

  const dispose = () => {
    void flush();
    disposed = true;
  };

  if(getCurrentScope()) {
    onScopeDispose(dispose);
  }

  return {
    stage,
    flush,
    dispose,
    stagedPeerIds: () => stagedPeerIdsRef.value
  };
}
