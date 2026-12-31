import {DialogKind, FolderKind} from '@backend/model/kinds.js';
import copy from '@helpers/object/copy';
import {
  isDialog,
  isForumTopic,
  isMonoforumDialog,
  isSavedDialog
} from '@appManagers/utils/dialogs/isDialog';
import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import getDialogIndexKey from '@appManagers/utils/dialogs/getDialogIndexKey';
import getDialogKey from '@appManagers/utils/dialogs/getDialogKey';
import draftsAreEqual from '@appManagers/utils/drafts/draftsAreEqual';

const DIALOG_KIND_MAP = Object.freeze({
  dialog: DialogKind.DIALOG,
  forumTopic: DialogKind.FORUM_TOPIC,
  forumTopicDeleted: DialogKind.FORUM_TOPIC_DELETED,
  savedDialog: DialogKind.SAVED_DIALOG,
  monoForumDialog: DialogKind.MONOFORUM_DIALOG
});

const FOLDER_KIND_MAP = Object.freeze({
  dialogFilter: FolderKind.REGULAR,
  dialogFilterChatlist: FolderKind.CHATLIST,
  dialogFilterDefault: FolderKind.DEFAULT
});

export default Object.freeze({
  kind: (dialog) => (dialog ? DIALOG_KIND_MAP[dialog._] || DialogKind.UNKNOWN : DialogKind.EMPTY),
  folderKind: (filter) => (filter && FOLDER_KIND_MAP[filter._]) || FolderKind.EMPTY,
  isDialog: (dialog) => isDialog(dialog),
  isForumTopic: (dialog) => isForumTopic(dialog),
  isForumTopicDeleted: (dialog) => dialog?._ === 'forumTopicDeleted',
  isSavedDialog: (dialog) => isSavedDialog(dialog),
  isMonoforumDialog: (dialog) => isMonoforumDialog(dialog),
  isPinned: (dialog) => !!dialog?.pFlags?.pinned,
  isUnreadMark: (dialog) => !!dialog?.pFlags?.unread_mark,
  isHidden: (dialog) => !!dialog?.pFlags?.hidden,
  isViewForumAsMessages: (dialog) => !!dialog?.pFlags?.view_forum_as_messages,
  hasNoPaidMessagesException: (dialog) => !!dialog?.pFlags?.nopaid_messages_exception,
  isDraft: (draft) => draft?._ === 'draftMessage',
  isDraftNoWebpage: (draft) => !!draft?.pFlags?.no_webpage,
  isFolderTitleNoAnimate: (filter) => !!filter?.pFlags?.title_noanimate,
  hasFolderMyInvites: (filter) => !!filter?.pFlags?.has_my_invites,
  isChatlistUpdates: (entity) => entity?._ === 'chatlistUpdates',
  getIndex: getDialogIndex,
  getIndexKey: getDialogIndexKey,
  isChatlistInviteAlready: (invite) => invite?._ === 'chatlists.chatlistInviteAlready',
  draftsAreEqual: (draft1, draft2) => !!draftsAreEqual(draft1, draft2),
  isClosed: (dialog) => !!dialog?.pFlags?.closed,
  folderFlags: (filter) => {
    const pFlags = filter?.pFlags;
    return {
      excludeRead: !!pFlags?.exclude_read,
      excludeMuted: !!pFlags?.exclude_muted,
      contacts: !!pFlags?.contacts,
      bots: !!pFlags?.bots,
      broadcasts: !!pFlags?.broadcasts,
      groups: !!pFlags?.groups,
      nonContacts: !!pFlags?.non_contacts
    };
  },
  createChatlistInviteAlready: (chatlistUpdates, filterId) => Object.assign({}, chatlistUpdates, {
    already_peers: [],
    _: 'chatlists.chatlistInviteAlready',
    filter_id: filterId
  }),
  hasFolderFlag: (filter, key) => !!(filter?.pFlags && key && filter.pFlags[key]),
  createEmptyFolder: () => ({
    _: 'dialogFilter',
    id: 0,
    title: {_: 'textWithEntities', text: '', entities: []},
    pFlags: {},
    pinned_peers: [],
    include_peers: [],
    exclude_peers: [],
    pinnedPeerIds: [],
    includePeerIds: [],
    excludePeerIds: []
  }),
  toggleFolderFlag: (filter, key) => {
    const next = copy(filter);
    const pFlags = next.pFlags || (next.pFlags = {});
    if(pFlags[key]) delete pFlags[key];
    else pFlags[key] = true;
    return next;
  },
  applyFolderCategoryFlags: (filter, {isExcluded = false, categoryKeys = []} = {}) => {
    const next = copy(filter);
    const pFlags = next.pFlags || (next.pFlags = {});
    for(const key of Object.keys(pFlags)) {
      const shouldDelete = isExcluded ? key.startsWith('exclude_') : !key.startsWith('exclude_');
      if(shouldDelete) delete pFlags[key];
    }
    for(const key of categoryKeys) {
      pFlags[key] = true;
    }
    return next;
  },
  toChatlistFilter: (filter) => ({
    ...filter,
    _: 'dialogFilterChatlist',
    pFlags: filter?._ === 'dialogFilter' ? {has_my_invites: true} : filter?.pFlags
  }),
  key: (dialog) => (dialog ? getDialogKey(dialog) : undefined)
});
