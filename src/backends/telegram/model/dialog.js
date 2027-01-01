import {DialogKind, FolderKind} from '@backend/model/kinds.js';
import copy from '@helpers/object/copy';
import canManageTopic from '@appManagers/utils/dialogs/canManageTopic';
import {
  isDialog,
  isForumTopic,
  isMonoforumDialog,
  isSavedDialog
} from '@appManagers/utils/dialogs/isDialog';
import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import getDialogIndexKey from '@appManagers/utils/dialogs/getDialogIndexKey';
import {getPinnedIndexByPosition} from '@appManagers/utils/dialogs/getDialogPinnedIndex';
import getDialogKey from '@appManagers/utils/dialogs/getDialogKey';
import draftsAreEqual from '@appManagers/utils/drafts/draftsAreEqual';
import {EMPTY_LIST} from './values';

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
  isUnread: (dialog) => !isSavedDialog(dialog) && Boolean(dialog?.unread_count || dialog?.pFlags?.unread_mark),
  isForumTopic: (dialog) => isForumTopic(dialog),
  isForumTopicDeleted: (dialog) => dialog?._ === 'forumTopicDeleted',
  isSavedDialog: (dialog) => isSavedDialog(dialog),
  isMonoforumDialog: (dialog) => isMonoforumDialog(dialog),
  isPinned: (dialog) => !!dialog?.pFlags?.pinned,
  isPinnedInFolder: (dialog, folder) => folder.pinnedPeerIds.includes(dialog.peerId),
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
  pinnedIndex: getPinnedIndexByPosition,
  chatlistMissingPeers: (entity) => entity?.missing_peers || EMPTY_LIST,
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
  key: (dialog) => (dialog ? getDialogKey(dialog) : undefined),
  topMessageId: (dialog) => dialog?.top_message,
  unreadCount: (dialog) => dialog?.unread_count,
  unreadMentionsCount: (dialog) => dialog?.unread_mentions_count,
  unreadReactionsCount: (dialog) => dialog?.unread_reactions_count,
  unreadPollVotesCount: (dialog) => dialog?.unread_poll_votes_count,
  readInboxMaxId: (dialog) => dialog?.read_inbox_max_id,
  readOutboxMaxId: (dialog) => dialog?.read_outbox_max_id,
  folderId: (dialog) => dialog?.folder_id,
  notifySettings: (dialog) => dialog?.notify_settings,
  autoDeletePeriod: (dialog) => dialog?.ttl_period,
  topicIcon: (topic) => topic && {color: topic.icon_color, emojiId: topic.icon_emoji_id},
  canManageTopic,
  folderPeers: (filter) => filter && {
    pinned: filter.pinned_peers || EMPTY_LIST,
    included: filter.include_peers || EMPTY_LIST,
    excluded: filter.exclude_peers || EMPTY_LIST
  },
  withFolderPeers: (filter, {pinned, included, excluded}) => ({
    ...filter,
    pinned_peers: pinned,
    include_peers: included,
    ...(filter._ === 'dialogFilterChatlist' ? {} : {exclude_peers: excluded})
  }),
  chatlistInviteDetails: (invite) => invite && {
    filterId: invite.filter_id,
    alreadyPeers: invite.already_peers,
    peers: invite.peers
  }
});
