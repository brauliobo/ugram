import {zipSync, strToU8} from 'fflate';
import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, MUTE_UNTIL} from '@appManagers/constants';

export const BASE_TIMESTAMP = 1735689600; // 2025-01-01T00:00:00Z
export const FORUM_PEER_ID = -200003;

// Minimal valid 1x1 RGB PNG bytes for offline synthetic document thumbnails
export const SAMPLE_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41,
  0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d,
  0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82
]);

const UNMUTED = {_: 'peerNotifySettings', pFlags: {}};
const MUTED = {_: 'peerNotifySettings', mute_until: MUTE_UNTIL, pFlags: {}};

function makePeerObject(peerId) {
  if(peerId > 0) return {_: 'peerUser', user_id: peerId};
  const chatId = Math.abs(peerId);
  if(chatId === 200001 || chatId === 200012 || chatId === 200014) {
    return {_: 'peerChat', chat_id: chatId};
  }
  return {_: 'peerChannel', channel_id: chatId};
}

function makeTopic({id, title, iconColor, date, topMessage, unread = 0, mentions = 0, reactions = 0, pinned = false, closed = false, index0}) {
  const pFlags = {};
  if(pinned) pFlags.pinned = true;
  if(closed) pFlags.closed = true;
  return {
    _: 'forumTopic',
    id,
    peerId: FORUM_PEER_ID,
    title,
    icon_color: iconColor,
    date,
    top_message: topMessage,
    unread_count: unread,
    unread_mentions_count: mentions,
    unread_reactions_count: reactions,
    pinned,
    pFlags,
    index_0: index0,
    notify_settings: closed ? MUTED : UNMUTED
  };
}

function makeDocument({id, fileName, mimeType, size, date, attributes = []}) {
  return {
    _: 'document',
    id,
    access_hash: `100000000000${id}`,
    file_reference: new Uint8Array([1, 2, 3, 4]),
    date,
    mime_type: mimeType,
    size,
    dc_id: 2,
    file_name: fileName,
    attributes: [{_: 'documentAttributeFilename', file_name: fileName}, ...attributes]
  };
}

function makeMessage({
  id, peerId, fromId, date, message, entities, replyTo, fwdFrom,
  editDate, reactions, views, forwards, docId, out = false
}) {
  const msg = {
    _: 'message',
    id,
    mid: id,
    peerId,
    peer_id: makePeerObject(peerId),
    date,
    message,
    pFlags: out ? {out: true} : {}
  };
  if(fromId !== undefined) {
    msg.fromId = fromId;
    msg.from_id = makePeerObject(fromId);
  }
  if(entities) msg.entities = entities;
  if(replyTo) msg.reply_to = replyTo;
  if(fwdFrom) msg.fwd_from = fwdFrom;
  if(editDate) msg.edit_date = editDate;
  if(reactions) msg.reactions = reactions;
  if(views !== undefined) msg.views = views;
  if(forwards !== undefined) msg.forwards = forwards;
  if(docId) {
    msg.media = {_: 'messageMediaDocument', document: DOCUMENTS_BY_ID[docId], pFlags: {}};
  }
  return msg;
}

function makeDialog({
  peerId, folderId = FOLDER_ID_ALL, topMessage, unread = 0, mentions = 0,
  reactions = 0, pinned = false, muted = false, indexes = {}
}) {
  return {
    _: 'dialog',
    peerId,
    peer: makePeerObject(peerId),
    folder_id: folderId,
    top_message: topMessage,
    unread_count: unread,
    unread_mentions_count: mentions,
    unread_reactions_count: reactions,
    pinned,
    pFlags: pinned ? {pinned: true} : {},
    notify_settings: muted ? MUTED : UNMUTED,
    ...indexes
  };
}

function makeUserFull(id, about, commonChats, extra = {}) {
  return {
    _: 'userFull',
    id,
    about,
    common_chats_count: commonChats,
    notify_settings: UNMUTED,
    pFlags: {},
    ...extra
  };
}

export const SELF_USER = {
  _: 'user',
  id: 100001,
  first_name: 'Alex',
  last_name: 'Mercer',
  username: 'alex_demo',
  premium: true,
  pFlags: {self: true, contact: true, premium: true},
  status: {_: 'userStatusOnline', expires: BASE_TIMESTAMP + 3600}
};

export const USERS = [
  {
    _: 'user', id: 100002, first_name: 'Maya', last_name: 'Lin', username: 'maya_demo',
    pFlags: {contact: true, mutual_contact: true},
    status: {_: 'userStatusOnline', expires: BASE_TIMESTAMP + 1800}
  },
  {
    _: 'user', id: 100003, first_name: 'Devon', last_name: 'Brooks', username: 'devon_demo',
    pFlags: {contact: true},
    status: {_: 'userStatusOffline', was_online: BASE_TIMESTAMP - 2400}
  },
  {
    _: 'user', id: 100004, first_name: 'Sora', last_name: 'Patel', username: 'sora_demo',
    pFlags: {contact: true},
    status: {_: 'userStatusRecently'}
  },
  {
    _: 'user', id: 100005, first_name: 'HelperBot', username: 'helper_demo_bot', bot: true,
    pFlags: {bot: true, verified: true}
  },
  {
    _: 'user', id: 100006, first_name: 'Liam', last_name: 'Chen', username: 'liam_demo',
    pFlags: {},
    status: {_: 'userStatusOffline', was_online: BASE_TIMESTAMP - 7200}
  },
  {
    _: 'user', id: 100007, first_name: 'Nora', last_name: 'Vance', username: 'nora_demo',
    pFlags: {contact: true},
    status: {_: 'userStatusLastWeek'}
  }
];

export const CHATS = [
  {
    _: 'chat', id: 200001, title: 'Design Collective', participants_count: 14,
    date: BASE_TIMESTAMP - 86400 * 60, version: 1, pFlags: {}
  },
  {
    _: 'channel', id: 200002, title: 'Engineering Guild', username: 'engineering_guild_demo',
    megagroup: true, participants_count: 1240, slowmode_seconds: 30,
    date: BASE_TIMESTAMP - 86400 * 120,
    pFlags: {megagroup: true, slowmode_enabled: true}
  },
  {
    _: 'channel', id: 200003, title: 'Knowledge Base', username: 'knowledge_base_demo',
    forum: true, forum_tabs: true, megagroup: true, participants_count: 320,
    date: BASE_TIMESTAMP - 86400 * 90,
    pFlags: {forum: true, forum_tabs: true, megagroup: true}
  },
  {
    _: 'channel', id: 200004, title: 'Daily Signal', username: 'daily_signal_demo',
    broadcast: true, participants_count: 18400,
    date: BASE_TIMESTAMP - 86400 * 200,
    pFlags: {broadcast: true}
  }
];

export const ARCHIVED_CHATS = [
  {_: 'channel', id: 200011, title: 'Release Notes Archive', username: 'release_notes_archive_demo', broadcast: true, participants_count: 410, date: BASE_TIMESTAMP - 86400 * 180, pFlags: {broadcast: true}},
  {_: 'chat', id: 200012, title: 'Legacy Sprint Room', participants_count: 8, date: BASE_TIMESTAMP - 86400 * 150, version: 1, pFlags: {}},
  {_: 'channel', id: 200013, title: 'Quarterly Digest', username: 'quarterly_digest_demo', broadcast: true, participants_count: 2300, date: BASE_TIMESTAMP - 86400 * 140, pFlags: {broadcast: true}},
  {_: 'chat', id: 200014, title: 'Standup History', participants_count: 11, date: BASE_TIMESTAMP - 86400 * 130, version: 1, pFlags: {}}
];

export const FORUM_TOPICS = [
  makeTopic({id: 101, title: 'Inbox', iconColor: 0x6FB9F0, date: BASE_TIMESTAMP - 120, topMessage: 4102, unread: 4, mentions: 1, pinned: true, index0: BASE_TIMESTAMP + 5000}),
  makeTopic({id: 1, title: 'General', iconColor: 0xFFD67E, date: BASE_TIMESTAMP - 300, topMessage: 4202, unread: 2, reactions: 1, pinned: true, index0: BASE_TIMESTAMP + 4000}),
  makeTopic({id: 102, title: 'Research', iconColor: 0xCB86DB, date: BASE_TIMESTAMP - 900, topMessage: 4302, unread: 7, index0: BASE_TIMESTAMP - 900}),
  makeTopic({id: 103, title: 'Books', iconColor: 0x8EEE98, date: BASE_TIMESTAMP - 1800, topMessage: 4403, unread: 3, index0: BASE_TIMESTAMP - 1800}),
  makeTopic({id: 104, title: 'Archive', iconColor: 0xFF93B2, date: BASE_TIMESTAMP - 7200, topMessage: 4501, unread: 0, closed: true, index0: BASE_TIMESTAMP - 7200})
];

export const FORUM_TOPICS_BY_PEER = {
  [FORUM_PEER_ID]: FORUM_TOPICS
};

export const DOCUMENTS_BY_ID = {
  '900001': makeDocument({id: '900001', fileName: 'architecture-guide.pdf', mimeType: 'application/pdf', size: 248320, date: BASE_TIMESTAMP - 4200}),
  '900002': makeDocument({id: '900002', fileName: 'systems-handbook.epub', mimeType: 'application/epub+zip', size: 164800, date: BASE_TIMESTAMP - 3600}),
  '900003': makeDocument({id: '900003', fileName: 'quarterly-roadmap.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 84200, date: BASE_TIMESTAMP - 3000}),
  '900004': makeDocument({id: '900004', fileName: 'design-spec.odt', mimeType: 'application/vnd.oasis.opendocument.text', size: 72100, date: BASE_TIMESTAMP - 2600}),
  '900005': makeDocument({id: '900005', fileName: 'wireframe-storyboard.cbz', mimeType: 'application/vnd.comicbook+zip', size: 512000, date: BASE_TIMESTAMP - 2100}),
  '900006': makeDocument({id: '900006', fileName: 'pipeline-config.yml', mimeType: 'text/yaml', size: 4096, date: BASE_TIMESTAMP - 1500}),
  '900007': makeDocument({
    id: '900007', fileName: 'ui-preview.png', mimeType: 'image/png', size: 98304, date: BASE_TIMESTAMP - 1100,
    attributes: [{_: 'documentAttributeImageSize', w: 1280, h: 720}]
  }),
  '900008': makeDocument({
    id: '900008', fileName: 'weekly-briefing.mp3', mimeType: 'audio/mpeg', size: 1843200, date: BASE_TIMESTAMP - 800,
    attributes: [{_: 'documentAttributeAudio', duration: 185, title: 'Weekly Briefing', performer: 'Daily Signal Studio', pFlags: {}}]
  })
};

export const MESSAGES_BY_PEER = {
  100002: [
    makeMessage({id: 1001, peerId: 100002, fromId: 100002, date: BASE_TIMESTAMP - 3200, message: 'Uploaded the updated layout preview for review.', docId: '900007'}),
    makeMessage({
      id: 1002, peerId: 100002, fromId: SELF_USER.id, date: BASE_TIMESTAMP - 2900,
      message: 'Looks sharp! Let us align the spacing around the avatar and title.',
      replyTo: {_: 'messageReplyHeader', reply_to_msg_id: 1001, pFlags: {}}, out: true
    }),
    makeMessage({
      id: 1003, peerId: 100002, fromId: 100002, date: BASE_TIMESTAMP - 180,
      message: 'Shared the #design checklist at https://demo.example/checklist',
      entities: [
        {_: 'messageEntityHashtag', offset: 11, length: 7},
        {_: 'messageEntityUrl', offset: 32, length: 30}
      ],
      reactions: {_: 'messageReactions', results: [{_: 'reactionCount', reaction: {_: 'reactionEmoji', emoticon: '👍'}, count: 2, chosen_order: 0}], pFlags: {}}
    })
  ],
  100003: [
    makeMessage({id: 1101, peerId: 100003, fromId: 100003, date: BASE_TIMESTAMP - 4800, message: 'Here is the pipeline configuration file for the staging runner.', docId: '900006'})
  ],
  100004: [
    makeMessage({id: 1201, peerId: 100004, fromId: 100004, date: BASE_TIMESTAMP - 5400, message: 'Drafted the quarterly roadmap document for next week.', docId: '900003'})
  ],
  100005: [
    makeMessage({id: 1301, peerId: 100005, fromId: 100005, date: BASE_TIMESTAMP - 6000, message: 'Welcome to HelperBot. Use /status or /digest to inspect workspace summaries.'})
  ],
  100007: [
    makeMessage({id: 1401, peerId: 100007, fromId: 100007, date: BASE_TIMESTAMP - 86400 * 3, message: 'Archived notes from last quarter are ready whenever you need them.'})
  ],
  [-200001]: [
    makeMessage({id: 2001, peerId: -200001, fromId: 100002, date: BASE_TIMESTAMP - 2700, message: 'Attached the ODT design specification for the sidebar refresh.', docId: '900004'}),
    makeMessage({id: 2002, peerId: -200001, fromId: 100006, date: BASE_TIMESTAMP - 2100, message: 'Here is the storyboard archive for the onboarding flow.', docId: '900005'})
  ],
  [-200002]: [
    makeMessage({
      id: 3001, peerId: -200002, fromId: 100003, date: BASE_TIMESTAMP - 4200,
      message: 'Published the architecture guide #perf https://demo.example/perf-notes',
      entities: [
        {_: 'messageEntityHashtag', offset: 33, length: 5},
        {_: 'messageEntityUrl', offset: 39, length: 31}
      ],
      docId: '900001'
    }),
    makeMessage({
      id: 3002, peerId: -200002, fromId: 100006, date: BASE_TIMESTAMP - 3600,
      message: 'Replying to the architecture guide: benchmark delta looks clean.',
      replyTo: {_: 'messageReplyHeader', reply_to_msg_id: 3001, pFlags: {}},
      editDate: BASE_TIMESTAMP - 3500,
      reactions: {
        _: 'messageReactions',
        results: [
          {_: 'reactionCount', reaction: {_: 'reactionEmoji', emoticon: '🔥'}, count: 5},
          {_: 'reactionCount', reaction: {_: 'reactionEmoji', emoticon: '👍'}, count: 3, chosen_order: 0}
        ],
        pFlags: {}
      }
    }),
    makeMessage({
      id: 3003, peerId: -200002, fromId: 100002, date: BASE_TIMESTAMP - 600,
      message: 'Forwarded update from Daily Signal @alex_demo please review the #release notes.',
      entities: [
        {_: 'messageEntityMention', offset: 35, length: 10},
        {_: 'messageEntityHashtag', offset: 64, length: 8}
      ],
      fwdFrom: {_: 'messageFwdHeader', from_id: {_: 'peerChannel', channel_id: 200004}, channel_post: 5001, date: BASE_TIMESTAMP - 900, pFlags: {}}
    })
  ],
  [FORUM_PEER_ID]: [
    makeMessage({
      id: 4101, peerId: FORUM_PEER_ID, fromId: 100002, date: BASE_TIMESTAMP - 240,
      message: 'Triage item for Inbox: verify search filter chips.',
      replyTo: {_: 'messageReplyHeader', reply_to_top_id: 101, forum_topic: true, pFlags: {forum_topic: true}}
    }),
    makeMessage({
      id: 4102, peerId: FORUM_PEER_ID, fromId: 100003, date: BASE_TIMESTAMP - 120,
      message: 'Queued #inbox follow-up with @alex_demo.',
      entities: [
        {_: 'messageEntityHashtag', offset: 7, length: 6},
        {_: 'messageEntityMention', offset: 29, length: 10}
      ],
      replyTo: {_: 'messageReplyHeader', reply_to_msg_id: 4101, reply_to_top_id: 101, forum_topic: true, pFlags: {forum_topic: true}}
    }),
    makeMessage({
      id: 4201, peerId: FORUM_PEER_ID, fromId: SELF_USER.id, date: BASE_TIMESTAMP - 450,
      message: 'Welcome to the Knowledge Base forum.',
      replyTo: {_: 'messageReplyHeader', reply_to_top_id: 1, forum_topic: true, pFlags: {forum_topic: true}}, out: true
    }),
    makeMessage({
      id: 4202, peerId: FORUM_PEER_ID, fromId: 100006, date: BASE_TIMESTAMP - 300,
      message: 'Pinned guidelines updated for Q1.',
      editDate: BASE_TIMESTAMP - 280,
      replyTo: {_: 'messageReplyHeader', reply_to_top_id: 1, forum_topic: true, pFlags: {forum_topic: true}},
      reactions: {_: 'messageReactions', results: [{_: 'reactionCount', reaction: {_: 'reactionEmoji', emoticon: '❤'}, count: 4}], pFlags: {}}
    }),
    makeMessage({
      id: 4302, peerId: FORUM_PEER_ID, fromId: 100004, date: BASE_TIMESTAMP - 900,
      message: 'Research notes and YAML benchmark config attached.', docId: '900006',
      replyTo: {_: 'messageReplyHeader', reply_to_top_id: 102, forum_topic: true, pFlags: {forum_topic: true}}
    }),
    makeMessage({
      id: 4402, peerId: FORUM_PEER_ID, fromId: 100002, date: BASE_TIMESTAMP - 2000,
      message: 'Added Systems Handbook EPUB to the Books shelf.', docId: '900002',
      replyTo: {_: 'messageReplyHeader', reply_to_top_id: 103, forum_topic: true, pFlags: {forum_topic: true}}
    }),
    makeMessage({
      id: 4403, peerId: FORUM_PEER_ID, fromId: 100003, date: BASE_TIMESTAMP - 1800,
      message: 'Also mirrored the PDF reference edition here.', docId: '900001',
      replyTo: {_: 'messageReplyHeader', reply_to_top_id: 103, forum_topic: true, pFlags: {forum_topic: true}}
    }),
    makeMessage({
      id: 4501, peerId: FORUM_PEER_ID, fromId: 100007, date: BASE_TIMESTAMP - 7200,
      message: 'Closed archive topic summary for reference.',
      replyTo: {_: 'messageReplyHeader', reply_to_top_id: 104, forum_topic: true, pFlags: {forum_topic: true}}
    })
  ],
  [-200004]: [
    makeMessage({
      id: 5001, peerId: -200004, date: BASE_TIMESTAMP - 1400,
      message: 'Daily Signal #briefing: deterministic offline testing kit is live at https://demo.example/signal',
      entities: [
        {_: 'messageEntityHashtag', offset: 13, length: 9},
        {_: 'messageEntityUrl', offset: 69, length: 27}
      ],
      views: 14280, forwards: 312, editDate: BASE_TIMESTAMP - 1320,
      reactions: {
        _: 'messageReactions',
        results: [
          {_: 'reactionCount', reaction: {_: 'reactionEmoji', emoticon: '👍'}, count: 420},
          {_: 'reactionCount', reaction: {_: 'reactionEmoji', emoticon: '🔥'}, count: 185}
        ],
        pFlags: {}
      }
    }),
    makeMessage({
      id: 5002, peerId: -200004, date: BASE_TIMESTAMP - 800,
      message: 'Audio edition of this week\'s briefing.',
      docId: '900008', views: 9840, forwards: 144
    })
  ]
};

export const FOLDERS = [
  {_: 'dialogFilterDefault', id: FOLDER_ID_ALL, localId: FOLDER_ID_ALL, title: 'All Chats'},
  {
    _: 'dialogFilter', id: 2, localId: 2, title: 'Work',
    include_peers: [
      {_: 'inputPeerUser', user_id: 100002},
      {_: 'inputPeerChannel', channel_id: 200002},
      {_: 'inputPeerChannel', channel_id: 200003}
    ],
    pinned_peers: [{_: 'inputPeerChannel', channel_id: 200003}],
    exclude_peers: [], pFlags: {}
  },
  {_: 'dialogFilter', id: 3, localId: 3, title: 'Groups', include_peers: [], pinned_peers: [], exclude_peers: [], pFlags: {groups: true}},
  {_: 'dialogFilter', id: 4, localId: 4, title: 'News', include_peers: [], pinned_peers: [], exclude_peers: [], pFlags: {broadcasts: true}}
];

export const DIALOGS = [
  // Active folder (folder_id: 0)
  makeDialog({peerId: 100002, topMessage: 1003, unread: 2, reactions: 1, pinned: true, indexes: {index_0: BASE_TIMESTAMP + 9000, index_2: BASE_TIMESTAMP + 8000}}),
  makeDialog({peerId: FORUM_PEER_ID, topMessage: 4102, unread: 16, mentions: 1, reactions: 1, pinned: true, indexes: {index_0: BASE_TIMESTAMP + 8500, index_2: BASE_TIMESTAMP + 9000, index_3: BASE_TIMESTAMP + 8500}}),
  makeDialog({peerId: -200002, topMessage: 3003, unread: 5, mentions: 1, indexes: {index_0: BASE_TIMESTAMP - 600, index_2: BASE_TIMESTAMP - 600, index_3: BASE_TIMESTAMP - 600}}),
  makeDialog({peerId: -200004, topMessage: 5002, unread: 3, indexes: {index_0: BASE_TIMESTAMP - 800, index_4: BASE_TIMESTAMP - 800}}),
  makeDialog({peerId: -200001, topMessage: 2002, unread: 1, indexes: {index_0: BASE_TIMESTAMP - 2100, index_3: BASE_TIMESTAMP - 2100}}),
  makeDialog({peerId: 100003, topMessage: 1101, unread: 0, indexes: {index_0: BASE_TIMESTAMP - 4800}}),
  makeDialog({peerId: 100004, topMessage: 1201, unread: 4, muted: true, indexes: {index_0: BASE_TIMESTAMP - 5400}}),
  makeDialog({peerId: 100005, topMessage: 1301, unread: 0, indexes: {index_0: BASE_TIMESTAMP - 6000}}),
  // Archived folder (folder_id: 1) — 5 dialogs totaling 42 unread (12 + 10 + 8 + 7 + 5)
  makeDialog({peerId: 100007, folderId: FOLDER_ID_ARCHIVE, topMessage: 1401, unread: 12, muted: true, indexes: {index_1: BASE_TIMESTAMP - 86400 * 3}}),
  makeDialog({peerId: -200011, folderId: FOLDER_ID_ARCHIVE, topMessage: 6001, unread: 10, muted: true, indexes: {index_1: BASE_TIMESTAMP - 86400 * 4}}),
  makeDialog({peerId: -200012, folderId: FOLDER_ID_ARCHIVE, topMessage: 6002, unread: 8, muted: true, indexes: {index_1: BASE_TIMESTAMP - 86400 * 5}}),
  makeDialog({peerId: -200013, folderId: FOLDER_ID_ARCHIVE, topMessage: 6003, unread: 7, muted: true, indexes: {index_1: BASE_TIMESTAMP - 86400 * 6}}),
  makeDialog({peerId: -200014, folderId: FOLDER_ID_ARCHIVE, topMessage: 6004, unread: 5, muted: true, indexes: {index_1: BASE_TIMESTAMP - 86400 * 7}})
];

export const PARTICIPANTS_BY_CHAT = {
  200001: {
    _: 'channels.channelParticipants',
    count: 4,
    participants: [
      {_: 'channelParticipantCreator', user_id: SELF_USER.id, date: BASE_TIMESTAMP - 86400 * 60},
      {_: 'channelParticipantAdmin', user_id: 100002, date: BASE_TIMESTAMP - 86400 * 55},
      {_: 'channelParticipant', user_id: 100004, date: BASE_TIMESTAMP - 86400 * 40},
      {_: 'channelParticipant', user_id: 100006, date: BASE_TIMESTAMP - 86400 * 30}
    ],
    users: [SELF_USER, USERS[0], USERS[2], USERS[4]]
  },
  200002: {
    _: 'channels.channelParticipants',
    count: 1240,
    participants: [
      {_: 'channelParticipantCreator', user_id: 100003, date: BASE_TIMESTAMP - 86400 * 120},
      {_: 'channelParticipantAdmin', user_id: SELF_USER.id, date: BASE_TIMESTAMP - 86400 * 110},
      {_: 'channelParticipantAdmin', user_id: 100002, date: BASE_TIMESTAMP - 86400 * 100},
      {_: 'channelParticipant', user_id: 100004, date: BASE_TIMESTAMP - 86400 * 80},
      {_: 'channelParticipant', user_id: 100005, date: BASE_TIMESTAMP - 86400 * 70},
      {_: 'channelParticipant', user_id: 100006, date: BASE_TIMESTAMP - 86400 * 60}
    ],
    users: [SELF_USER, USERS[0], USERS[1], USERS[2], USERS[3], USERS[4]]
  },
  200003: {
    _: 'channels.channelParticipants',
    count: 320,
    participants: [
      {_: 'channelParticipantCreator', user_id: SELF_USER.id, date: BASE_TIMESTAMP - 86400 * 90},
      {_: 'channelParticipantAdmin', user_id: 100002, date: BASE_TIMESTAMP - 86400 * 85},
      {_: 'channelParticipant', user_id: 100003, date: BASE_TIMESTAMP - 86400 * 70},
      {_: 'channelParticipant', user_id: 100004, date: BASE_TIMESTAMP - 86400 * 65},
      {_: 'channelParticipant', user_id: 100006, date: BASE_TIMESTAMP - 86400 * 50},
      {_: 'channelParticipant', user_id: 100007, date: BASE_TIMESTAMP - 86400 * 45}
    ],
    users: [SELF_USER, ...USERS]
  },
  200004: {
    _: 'channels.channelParticipants',
    count: 18400,
    participants: [
      {_: 'channelParticipantCreator', user_id: 100003, date: BASE_TIMESTAMP - 86400 * 200},
      {_: 'channelParticipantAdmin', user_id: 100002, date: BASE_TIMESTAMP - 86400 * 190}
    ],
    users: [USERS[0], USERS[1]]
  }
};

export const PROFILES_BY_PEER = {
  [SELF_USER.id]: makeUserFull(SELF_USER.id, 'Synthetic demo profile for offline UI verification.', 3),
  100002: makeUserFull(100002, 'Product designer focusing on typography and spacing.', 3),
  100003: makeUserFull(100003, 'Systems engineer working on offline test harnesses.', 2),
  100004: makeUserFull(100004, 'Documentation and research notes.', 2, {notify_settings: MUTED}),
  100005: makeUserFull(100005, 'Synthetic helper bot for deterministic command demos.', 1, {
    bot_info: {
      _: 'botInfo',
      user_id: 100005,
      description: 'Deterministic demo assistant',
      commands: [
        {_: 'botCommand', command: 'status', description: 'Show demo status'},
        {_: 'botCommand', command: 'digest', description: 'Summarize unread topics'}
      ]
    }
  }),
  100006: makeUserFull(100006, 'Engineering guild contributor.', 2),
  100007: makeUserFull(100007, 'Archived project contact.', 1, {notify_settings: MUTED}),
  [-200001]: {
    _: 'chatFull',
    id: 200001,
    about: 'Design reviews, specs, and visual QA notes.',
    participants_count: 14,
    participants: {
      _: 'chatParticipants',
      chat_id: 200001,
      participants: PARTICIPANTS_BY_CHAT[200001].participants.map((p) => ({
        _: 'chatParticipant', user_id: p.user_id, inviter_id: SELF_USER.id, date: p.date
      })),
      version: 1
    },
    notify_settings: UNMUTED,
    pFlags: {}
  },
  [-200002]: {
    _: 'channelFull', id: 200002, about: 'Large engineering megagroup with 30s slowmode.',
    participants_count: 1240, admins_count: 3, online_count: 184, slowmode_seconds: 30,
    notify_settings: UNMUTED, pFlags: {can_view_participants: true}
  },
  [FORUM_PEER_ID]: {
    _: 'channelFull', id: 200003, about: 'Structured forum workspace organized by topic tabs.',
    participants_count: 320, admins_count: 2, online_count: 47,
    notify_settings: UNMUTED, pFlags: {can_view_participants: true}
  },
  [-200004]: {
    _: 'channelFull', id: 200004, about: 'Daily Signal broadcast channel for synthetic news posts.',
    participants_count: 18400, notify_settings: UNMUTED, pFlags: {}
  }
};

export function createSampleDocumentBlobs() {
  const epubBytes = zipSync({
    'mimetype': strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8(
      '<container version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
    ),
    'OEBPS/content.opf': strToU8(
      '<package version="3.0"><metadata><dc:title>Systems Handbook</dc:title></metadata><manifest><item id="cover" href="images/cover.png" media-type="image/png" properties="cover-image"/></manifest></package>'
    ),
    'OEBPS/images/cover.png': SAMPLE_PNG_BYTES
  });

  const odtBytes = zipSync({
    'mimetype': strToU8('application/vnd.oasis.opendocument.text'),
    'content.xml': strToU8('<office:document-content><office:body><office:text><text:p>Design Spec</text:p></office:text></office:body></office:document-content>'),
    'Thumbnails/thumbnail.png': SAMPLE_PNG_BYTES
  });

  const docxBytes = zipSync({
    '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    'word/document.xml': strToU8('<w:document><w:body><w:p><w:r><w:t>Quarterly Roadmap</w:t></w:r></w:p></w:body></w:document>'),
    'word/media/image1.png': SAMPLE_PNG_BYTES
  });

  const cbzBytes = zipSync({
    'pages/01_cover.png': SAMPLE_PNG_BYTES,
    'pages/02_storyboard.png': SAMPLE_PNG_BYTES
  });

  const ymlBytes = strToU8('pipeline:\n  name: demo-ci\n  deterministic: true\n  stages:\n    - lint\n    - unit\n    - ui-audit\n');

  const epub = new Blob([epubBytes], {type: 'application/epub+zip'});
  const odt = new Blob([odtBytes], {type: 'application/vnd.oasis.opendocument.text'});
  const docx = new Blob([docxBytes], {type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
  const cbz = new Blob([cbzBytes], {type: 'application/vnd.comicbook+zip'});
  const yml = new Blob([ymlBytes], {type: 'text/yaml'});
  const png = new Blob([SAMPLE_PNG_BYTES], {type: 'image/png'});

  return {
    epub, odt, docx, cbz, yml, png,
    bytes: {epub: epubBytes, odt: odtBytes, docx: docxBytes, cbz: cbzBytes, yml: ymlBytes, png: SAMPLE_PNG_BYTES},
    byDocId: {'900002': epub, '900003': docx, '900004': odt, '900005': cbz, '900006': yml, '900007': png}
  };
}

export const ANONYMIZED_DATASET = {
  SELF_USER,
  USERS,
  CHATS,
  ARCHIVED_CHATS,
  DIALOGS,
  FOLDERS,
  FORUM_PEER_ID,
  FORUM_TOPICS,
  FORUM_TOPICS_BY_PEER,
  DOCUMENTS_BY_ID,
  MESSAGES_BY_PEER,
  PARTICIPANTS_BY_CHAT,
  PROFILES_BY_PEER
};
