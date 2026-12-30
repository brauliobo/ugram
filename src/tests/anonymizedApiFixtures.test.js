import {describe, expect, it} from 'vitest';
import {strFromU8, unzipSync} from 'fflate';
import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE} from '@appManagers/constants';
import {createDialogsStore} from '@stores/dialogs';
import {createPeersStore} from '@stores/peers';
import {
  extractCbzThumbnailData,
  extractEpubThumbnailData,
  extractOdfThumbnailData,
  extractOoxmlThumbnailData
} from '@helpers/documentThumbnails/zipExtractors';
import {
  ANONYMIZED_DATASET,
  CHATS,
  DIALOGS,
  DOCUMENTS_BY_ID,
  FOLDERS,
  FORUM_PEER_ID,
  FORUM_TOPICS,
  MESSAGES_BY_PEER,
  PARTICIPANTS_BY_CHAT,
  PROFILES_BY_PEER,
  SAMPLE_PNG_BYTES,
  SELF_USER,
  USERS,
  auditAvatarTitleSpacing,
  auditInlineIconVerticalAlignment,
  auditInputPlaceholderAlignment,
  auditNoHorizontalOverflow,
  auditNoMissingGlyphs,
  auditNoSiblingOverlap,
  auditNoVisibleEmptyBadges,
  auditReadableFontSizes,
  createAnonymizedManagers,
  createSampleDocumentBlobs
} from './fixtures/anonymizedApi';

function setRect(el, {left = 0, top = 0, width = 0, height = 0}) {
  const rect = {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON() {
      return this;
    }
  };
  el.getBoundingClientRect = () => rect;
  return rect;
}

describe('anonymizedApi fixture dataset', () => {
  it('provides complete deterministic users, chats, forum topics, folders, dialogs, messages, participants, and profiles', () => {
    expect(SELF_USER).toMatchObject({
      _: 'user',
      id: 100001,
      first_name: 'Alex',
      last_name: 'Mercer',
      username: 'alex_demo',
      premium: true
    });
    expect(USERS).toHaveLength(6);
    expect(USERS.some((u) => u.pFlags?.bot && u.first_name === 'HelperBot')).toBe(true);

    const regularGroup = CHATS.find((c) => c.id === 200001);
    const megagroup = CHATS.find((c) => c.id === 200002);
    const forumGroup = CHATS.find((c) => c.id === 200003);
    const broadcast = CHATS.find((c) => c.id === 200004);

    expect(regularGroup).toMatchObject({title: 'Design Collective', _: 'chat'});
    expect(megagroup).toMatchObject({
      title: 'Engineering Guild',
      megagroup: true,
      participants_count: 1240,
      slowmode_seconds: 30
    });
    expect(forumGroup).toMatchObject({
      title: 'Knowledge Base',
      forum: true,
      forum_tabs: true,
      megagroup: true
    });
    expect(broadcast).toMatchObject({
      title: 'Daily Signal',
      broadcast: true,
      participants_count: 18400
    });

    expect(FORUM_TOPICS.map((t) => t.title)).toEqual(['Inbox', 'General', 'Research', 'Books', 'Archive']);
    expect(FORUM_TOPICS.every((t) => typeof t.icon_color === 'number' && t.icon_color > 0)).toBe(true);
    expect(FORUM_TOPICS.filter((t) => t.pinned).length).toBeGreaterThanOrEqual(2);

    expect(FOLDERS.map((f) => f.title)).toEqual(['All Chats', 'Work', 'Groups', 'News']);

    const activeDialogs = DIALOGS.filter((d) => d.folder_id === FOLDER_ID_ALL);
    const archivedDialogs = DIALOGS.filter((d) => d.folder_id === FOLDER_ID_ARCHIVE);
    expect(activeDialogs.length).toBeGreaterThanOrEqual(6);
    expect(archivedDialogs).toHaveLength(5);
    expect(archivedDialogs.reduce((sum, d) => sum + d.unread_count, 0)).toBe(42);

    const allMessages = Object.values(MESSAGES_BY_PEER).flat();
    expect(allMessages.some((m) => m.reply_to?.reply_to_msg_id)).toBe(true);
    expect(allMessages.some((m) => m.fwd_from)).toBe(true);
    expect(allMessages.some((m) => m.edit_date)).toBe(true);
    expect(allMessages.some((m) => m.reactions?.results?.length)).toBe(true);
    expect(allMessages.some((m) => m.views > 0 && m.forwards > 0)).toBe(true);
    expect(allMessages.some((m) => m.entities?.some((e) => e._ === 'messageEntityHashtag'))).toBe(true);
    expect(allMessages.some((m) => m.entities?.some((e) => e._ === 'messageEntityUrl'))).toBe(true);

    const docExts = Object.values(DOCUMENTS_BY_ID).map((d) => d.file_name.split('.').pop());
    expect(docExts.sort()).toEqual(['cbz', 'docx', 'epub', 'mp3', 'odt', 'pdf', 'png', 'yml']);

    expect(PARTICIPANTS_BY_CHAT[200002].participants.length).toBeGreaterThanOrEqual(5);
    expect(PROFILES_BY_PEER[100002]._).toBe('userFull');
    expect(PROFILES_BY_PEER[-200001]._).toBe('chatFull');
    expect(PROFILES_BY_PEER[-200002]._).toBe('channelFull');
  });

  it('contains zero PII or real personal contact data', () => {
    const serialized = JSON.stringify(ANONYMIZED_DATASET);
    // No email addresses
    expect(serialized).not.toMatch(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
    // No international phone numbers
    expect(serialized).not.toMatch(/\+\d{7,15}/);
    // All URLs stay within RFC 2606 .example domain
    const urls = serialized.match(/https?:\/\/[^"\s]+/g) || [];
    expect(urls.length).toBeGreaterThan(0);
    for(const url of urls) {
      expect(url).toMatch(/^https:\/\/demo\.example\//);
    }
    // No user has a phone property
    for(const user of [SELF_USER, ...USERS]) {
      expect(user.phone).toBeUndefined();
    }
  });
});

describe('createSampleDocumentBlobs', () => {
  it('synthesizes valid offline ZIP/EPUB/ODT/DOCX/CBZ/YML blobs compatible with thumbnail extractors', async() => {
    const blobs = createSampleDocumentBlobs();
    expect(blobs.epub).toBeInstanceOf(Blob);
    expect(blobs.odt).toBeInstanceOf(Blob);
    expect(blobs.docx).toBeInstanceOf(Blob);
    expect(blobs.cbz).toBeInstanceOf(Blob);
    expect(blobs.yml).toBeInstanceOf(Blob);

    expect(blobs.epub.size).toBeGreaterThan(0);
    expect(blobs.odt.size).toBeGreaterThan(0);
    expect(blobs.docx.size).toBeGreaterThan(0);
    expect(blobs.cbz.size).toBeGreaterThan(0);
    expect(blobs.yml.size).toBeGreaterThan(0);

    const epubThumb = extractEpubThumbnailData(blobs.bytes.epub);
    expect(epubThumb?.mimeType).toBe('image/png');
    expect(epubThumb?.imageBytes).toEqual(SAMPLE_PNG_BYTES);

    const odtThumb = extractOdfThumbnailData(blobs.bytes.odt);
    expect(odtThumb?.mimeType).toBe('image/png');
    expect(odtThumb?.imageBytes).toEqual(SAMPLE_PNG_BYTES);

    const docxThumb = extractOoxmlThumbnailData(blobs.bytes.docx);
    expect(docxThumb?.mimeType).toBe('image/png');
    expect(docxThumb?.imageBytes).toEqual(SAMPLE_PNG_BYTES);

    const cbzThumb = extractCbzThumbnailData(blobs.bytes.cbz);
    expect(cbzThumb?.mimeType).toBe('image/png');
    expect(cbzThumb?.imageBytes).toEqual(SAMPLE_PNG_BYTES);

    const epubEntries = unzipSync(blobs.bytes.epub);
    expect(strFromU8(epubEntries['mimetype'])).toBe('application/epub+zip');

    const ymlContent = strFromU8(blobs.bytes.yml);
    expect(ymlContent).toContain('deterministic: true');
  });
});

describe('createAnonymizedManagers', () => {
  it('serves deterministic dialogs, forum topics, participants, search, and store seeding', async() => {
    const managers = createAnonymizedManagers();

    const active = await managers.dialogsStorage.getDialogs({filterId: FOLDER_ID_ALL});
    const archived = await managers.dialogsStorage.getDialogs({filterId: FOLDER_ID_ARCHIVE});
    expect(active.dialogs.length).toBeGreaterThanOrEqual(6);
    expect(archived.dialogs).toHaveLength(5);

    const archivedUnread = await managers.dialogsStorage.getFolderUnreadCount(FOLDER_ID_ARCHIVE);
    expect(archivedUnread.unreadCount).toBe(42);

    const topicsRes = await managers.dialogsStorage.getForumTopics(FORUM_PEER_ID);
    expect(topicsRes.topics.map((t) => t.title)).toContain('Books');
    expect(topicsRes.count).toBe(5);

    const participants = await managers.appProfileManager.getChannelParticipants({
      id: 200002,
      filter: {_: 'channelParticipantsSearch', q: 'maya'}
    });
    expect(participants.participants).toHaveLength(1);
    expect(participants.users[0].username).toBe('maya_demo');

    const fromSearch = await managers.appMessagesManager.getSearch({
      peerId: -200002,
      fromPeerId: 100003,
      query: 'architecture'
    });
    expect(fromSearch.count).toBe(1);
    expect(fromSearch.messages[0].id).toBe(3001);

    const topicSearch = await managers.appMessagesManager.getSearch({
      peerId: FORUM_PEER_ID,
      threadId: 103
    });
    expect(topicSearch.count).toBe(2);

    const epubBlob = await managers.appDocsManager.downloadDoc('900002');
    expect(epubBlob).toBeInstanceOf(Blob);
    expect(epubBlob.type).toBe('application/epub+zip');

    const apiParticipants = await managers.apiManager.invokeApi('channels.getParticipants', {
      channel: {_: 'inputChannel', channel_id: 200002},
      filter: {_: 'channelParticipantsSearch', q: 'liam'}
    });
    expect(apiParticipants.participants).toHaveLength(1);

    // Seed isolated stores cleanly
    const peersStore = createPeersStore();
    const dialogsStore = createDialogsStore();
    managers.seedStores({peersStore, dialogsStore});

    expect(peersStore.getPeer(100002)?.username).toBe('maya_demo');
    expect(peersStore.getPeer(FORUM_PEER_ID)?.title).toBe('Knowledge Base');
    expect(dialogsStore.getFolderDialogs(FOLDER_ID_ARCHIVE)).toHaveLength(5);
    expect(dialogsStore.getForumTopics(FORUM_PEER_ID)).toHaveLength(5);
    expect(dialogsStore.isFolderLoaded(FOLDER_ID_ALL)).toBe(true);
    expect(dialogsStore.isFolderLoaded(FOLDER_ID_ARCHIVE)).toBe(true);
  });
});

describe('uiAuditors', () => {
  it('auditNoSiblingOverlap passes on separated siblings and catches overlap', () => {
    const a = document.createElement('div');
    const b = document.createElement('div');
    document.body.append(a, b);
    try {
      setRect(a, {left: 0, top: 0, width: 100, height: 32});
      setRect(b, {left: 108, top: 0, width: 100, height: 32});
      expect(auditNoSiblingOverlap([a, b]).ok).toBe(true);

      setRect(b, {left: 90, top: 0, width: 100, height: 32});
      const bad = auditNoSiblingOverlap([a, b]);
      expect(bad.ok).toBe(false);
      expect(bad.violations).toHaveLength(1);
      expect(bad.violations[0].overlapX).toBe(10);
    } finally {
      a.remove();
      b.remove();
    }
  });

  it('auditNoVisibleEmptyBadges passes on populated/hidden badges and catches empty visible badges', () => {
    const root = document.createElement('div');
    const populated = document.createElement('span');
    populated.className = 'badge';
    populated.textContent = '5';
    setRect(populated, {left: 0, top: 0, width: 20, height: 20});

    const hiddenEmpty = document.createElement('span');
    hiddenEmpty.className = 'badge';
    hiddenEmpty.style.display = 'none';
    setRect(hiddenEmpty, {left: 0, top: 0, width: 20, height: 20});

    root.append(populated, hiddenEmpty);
    document.body.append(root);
    try {
      expect(auditNoVisibleEmptyBadges(root).ok).toBe(true);

      const emptyVisible = document.createElement('span');
      emptyVisible.className = 'dialog-subtitle-badge';
      setRect(emptyVisible, {left: 30, top: 0, width: 18, height: 18});
      root.append(emptyVisible);

      const bad = auditNoVisibleEmptyBadges(root);
      expect(bad.ok).toBe(false);
      expect(bad.violations).toHaveLength(1);
    } finally {
      root.remove();
    }
  });

  it('auditNoMissingGlyphs passes on valid text and catches \\u0000 invalid glyphs', () => {
    const root = document.createElement('div');
    const clean = document.createElement('span');
    clean.textContent = 'Knowledge Base';
    root.append(clean);
    document.body.append(root);
    try {
      expect(auditNoMissingGlyphs(root).ok).toBe(true);

      const broken = document.createElement('span');
      broken.className = 'tgico';
      broken.textContent = '\u0000';
      root.append(broken);

      const bad = auditNoMissingGlyphs(root);
      expect(bad.ok).toBe(false);
      expect(bad.violations).toHaveLength(1);
      expect(bad.violations[0].source).toBe('text');
    } finally {
      root.remove();
    }
  });

  it('auditNoHorizontalOverflow passes within bounds and catches scroll/rect overflow', () => {
    const root = document.createElement('div');
    const child = document.createElement('div');
    root.append(child);
    document.body.append(root);
    try {
      Object.defineProperty(root, 'clientWidth', {configurable: true, value: 320});
      Object.defineProperty(root, 'scrollWidth', {configurable: true, value: 320});
      setRect(root, {left: 0, top: 0, width: 320, height: 200});
      setRect(child, {left: 0, top: 0, width: 300, height: 40});
      expect(auditNoHorizontalOverflow(root).ok).toBe(true);

      Object.defineProperty(root, 'scrollWidth', {configurable: true, value: 380});
      setRect(child, {left: 0, top: 0, width: 380, height: 40});
      const bad = auditNoHorizontalOverflow(root);
      expect(bad.ok).toBe(false);
      expect(bad.overflowPx).toBe(60);
      expect(bad.violations.length).toBeGreaterThanOrEqual(1);
    } finally {
      root.remove();
    }
  });

  it('auditInputPlaceholderAlignment checks vertical centering and search icon overlap', () => {
    const container = document.createElement('div');
    const icon = document.createElement('span');
    icon.className = 'input-search-icon';
    const input = document.createElement('input');
    const placeholder = document.createElement('span');
    placeholder.className = 'input-field-placeholder';
    container.append(icon, input, placeholder);
    document.body.append(container);
    try {
      setRect(container, {left: 0, top: 0, width: 260, height: 40});
      setRect(input, {left: 0, top: 0, width: 260, height: 40});
      setRect(icon, {left: 12, top: 10, width: 20, height: 20});
      setRect(placeholder, {left: 42, top: 11, width: 100, height: 18});

      expect(auditInputPlaceholderAlignment(container).ok).toBe(true);

      // Shift placeholder vertically by 10px and overlap leading icon
      setRect(placeholder, {left: 20, top: 21, width: 100, height: 18});
      const bad = auditInputPlaceholderAlignment(container);
      expect(bad.ok).toBe(false);
      expect(bad.violations.map((v) => v.reason)).toEqual(['vertical-misalignment', 'icon-overlap']);
    } finally {
      container.remove();
    }
  });

  it('auditAvatarTitleSpacing checks minimum gap and catches cramped or overlapping layouts', () => {
    const avatar = document.createElement('div');
    const title = document.createElement('div');
    setRect(avatar, {left: 12, top: 10, width: 42, height: 42});
    setRect(title, {left: 66, top: 18, width: 120, height: 20});
    expect(auditAvatarTitleSpacing(avatar, title, 8).ok).toBe(true);

    setRect(title, {left: 56, top: 18, width: 120, height: 20});
    const bad = auditAvatarTitleSpacing(avatar, title, 8);
    expect(bad.ok).toBe(false);
    expect(bad.gapPx).toBe(2);
  });

  it('auditInlineIconVerticalAlignment checks vertical center delta', () => {
    const icon = document.createElement('span');
    const text = document.createElement('span');
    setRect(icon, {left: 0, top: 10, width: 16, height: 16});
    setRect(text, {left: 20, top: 9, width: 80, height: 18});
    expect(auditInlineIconVerticalAlignment(icon, text, 3).ok).toBe(true);

    setRect(icon, {left: 0, top: 2, width: 16, height: 16});
    const bad = auditInlineIconVerticalAlignment(icon, text, 3);
    expect(bad.ok).toBe(false);
    expect(bad.deltaPx).toBe(8);
  });

  it('auditReadableFontSizes passes readable sizes and catches tiny text', () => {
    const root = document.createElement('div');
    const label = document.createElement('span');
    label.className = 'label';
    label.style.fontSize = '13px';
    label.textContent = 'Readable';
    root.append(label);
    document.body.append(root);
    try {
      expect(auditReadableFontSizes(root, ['.label'], 11).ok).toBe(true);

      const tiny = document.createElement('span');
      tiny.className = 'label';
      tiny.style.fontSize = '9px';
      tiny.textContent = 'Too small';
      root.append(tiny);

      const bad = auditReadableFontSizes(root, ['.label'], 11);
      expect(bad.ok).toBe(false);
      expect(bad.violations).toHaveLength(1);
      expect(bad.violations[0].fontSize).toBe(9);
    } finally {
      root.remove();
    }
  });
});
