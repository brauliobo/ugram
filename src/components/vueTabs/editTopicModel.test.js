import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {GENERAL_TOPIC_ID, TOPIC_COLORS} from '@appManagers/constants';
import {
  TOPIC_COLOR_OPTIONS,
  createEditTopicController,
  formatTopicColorHex,
  getTopicAbbreviation,
  loadDefaultTopicIcons,
  validateEditTopicDraft
} from '@components/vueTabs/editTopicModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

describe('editTopicModel', () => {
  it('exposes all 6 official Telegram topic colors and formats abbreviations', () => {
    expect(TOPIC_COLOR_OPTIONS.map((o) => o.value)).toEqual(TOPIC_COLORS);
    expect(TOPIC_COLOR_OPTIONS.map((o) => o.hex)).toEqual([
      '#6fb9f0',
      '#ffd67e',
      '#cb86db',
      '#8eee98',
      '#ff93b2',
      '#fb6f5f'
    ]);
    expect(formatTopicColorHex(0x0000ff)).toBe('#0000ff');
    expect(getTopicAbbreviation('Announcements')).toBe('A');
    expect(getTopicAbbreviation('')).toBe('A');
  });

  it('validates title length and detects changed topic fields including showInTopics and icon clearing', () => {
    const original = {
      _: 'forumTopic',
      id: 3,
      title: 'Announcements',
      icon_color: 0x6fb9f0,
      icon_emoji_id: '5309984423003823246',
      pFlags: {hidden: false}
    };
    expect(validateEditTopicDraft({title: '', iconColor: original.icon_color, iconEmojiId: original.icon_emoji_id, showInTopics: true}, original).canSave).toBe(false);
    expect(validateEditTopicDraft({title: 'Announcements', iconColor: original.icon_color, iconEmojiId: original.icon_emoji_id, showInTopics: true}, original).canSave).toBe(false);
    expect(validateEditTopicDraft({title: 'Announcements', iconColor: original.icon_color, iconEmojiId: original.icon_emoji_id, showInTopics: false}, original).canSave).toBe(true);
    expect(validateEditTopicDraft({title: 'Announcements', iconColor: original.icon_color, iconEmojiId: 0, showInTopics: true}, original).canSave).toBe(true);
    expect(validateEditTopicDraft({title: 'a'.repeat(71), iconColor: 1}, undefined).titleValid).toBe(false);
  });

  it('loads official forum topic default icons from stickersManager and degrades gracefully', async() => {
    const docs = [
      {_: 'document', id: '101', stickerEmojiRaw: '📢'},
      {_: 'document', id: '102', stickerEmojiRaw: '💡'}
    ];
    const getStickerSet = vi.fn(async() => ({_: 'messages.stickerSet', documents: docs}));
    expect(await loadDefaultTopicIcons({getStickerSet})).toEqual(docs);
    expect(getStickerSet).toHaveBeenCalledWith({_: 'inputStickerSetEmojiDefaultTopicIcons'});

    expect(await loadDefaultTopicIcons(undefined)).toEqual([]);
    expect(await loadDefaultTopicIcons({getStickerSet: vi.fn(async() => {
      throw new Error('offline');
    })})).toEqual([]);
  });

  it('sends inverted hidden flag to editForumTopic matching Show in Topics semantics', async() => {
    const editForumTopic = vi.fn(async() => {});
    const close = vi.fn();
    const controller = createEditTopicController({
      managers: ((__m) => { mockBackend({dialogs: {...__m.dialogsStorage}}); return __m; })({
        messagesManager: {createForumTopic: vi.fn(), editForumTopic},
        dialogsStorage: {getForumTopic: vi.fn()}
      }),
      payload: {peerId: -10011, threadId: GENERAL_TOPIC_ID},
      close
    });
    const visibleOriginal = {
      _: 'forumTopic',
      id: GENERAL_TOPIC_ID,
      title: 'General',
      icon_color: 0x6fb9f0,
      icon_emoji_id: undefined,
      pFlags: {hidden: false}
    };
    expect(await controller.save({title: 'General', iconColor: 0x6fb9f0, iconEmojiId: undefined, showInTopics: false}, visibleOriginal)).toBe(true);
    expect(editForumTopic).toHaveBeenLastCalledWith({
      peerId: -10011,
      topicId: GENERAL_TOPIC_ID,
      title: 'General',
      iconEmojiId: 0,
      hidden: true
    });

    const hiddenOriginal = {...visibleOriginal, pFlags: {hidden: true}};
    expect(await controller.save({title: 'General', iconColor: 0x6fb9f0, iconEmojiId: undefined, showInTopics: true}, hiddenOriginal)).toBe(true);
    expect(editForumTopic).toHaveBeenLastCalledWith({
      peerId: -10011,
      topicId: GENERAL_TOPIC_ID,
      title: 'General',
      iconEmojiId: 0,
      hidden: false
    });
  });

  it('loads default icons, selects and clears custom icon_emoji_id, and saves via editForumTopic', async() => {
    const iconDoc = {_: 'document', id: '5309984423003823246', stickerEmojiRaw: '📢'};
    const editForumTopic = vi.fn(async() => {});
    const close = vi.fn();
    const controller = createEditTopicController({
      managers: ((__m) => { mockBackend({dialogs: {...__m.dialogsStorage}}); return __m; })({
        messagesManager: {createForumTopic: vi.fn(), editForumTopic},
        dialogsStorage: {
          getForumTopic: vi.fn(async() => ({
            _: 'forumTopic',
            id: 7,
            title: 'Updates',
            icon_color: TOPIC_COLORS[2],
            icon_emoji_id: undefined,
            pFlags: {}
          }))
        },
        stickersManager: {
          getStickerSet: vi.fn(async() => ({_: 'messages.stickerSet', documents: [iconDoc]}))
        }
      }),
      payload: {peerId: -10055, threadId: 7},
      close
    });

    await controller.load();
    expect(controller.getSnapshot().defaultIcons).toEqual([iconDoc]);
    expect(controller.getSnapshot().iconHex).toBe('#cb86db');

    controller.selectIconEmoji(iconDoc);
    expect(controller.getSnapshot().iconEmojiId).toBe('5309984423003823246');
    expect(controller.getSnapshot().selectedIconDoc).toBe(iconDoc);
    expect(controller.getSnapshot().validation.canSave).toBe(true);

    expect(await controller.save()).toBe(true);
    expect(editForumTopic).toHaveBeenCalledWith({
      peerId: -10055,
      topicId: 7,
      title: 'Updates',
      iconEmojiId: '5309984423003823246',
      hidden: undefined
    });

    // Clearing back to default colored bubble sends iconEmojiId: 0
    controller.selectIconEmoji(0);
    expect(controller.getSnapshot().iconEmojiId).toBeUndefined();
    expect(controller.getSnapshot().selectedIconDoc).toBeUndefined();
    controller.dispose();
  });

  it('creates a topic with chosen color swatch, closes the tab, and opens the new thread', async() => {
    const createForumTopic = vi.fn(async() => 19);
    const close = vi.fn();
    const openTopic = vi.fn();
    const controller = createEditTopicController({
      managers: ((__m) => { mockBackend({dialogs: {...__m.dialogsStorage}}); return __m; })({
        messagesManager: {createForumTopic, editForumTopic: vi.fn()},
        dialogsStorage: {getForumTopic: vi.fn()}
      }),
      payload: {peerId: 11},
      close,
      navigation: {openTopic}
    });
    controller.setTitle('Roadmap');
    controller.setIconColor(TOPIC_COLORS[4]);
    expect(await controller.save()).toBe(true);
    expect(createForumTopic).toHaveBeenCalledWith({
      peerId: 11,
      iconColor: TOPIC_COLORS[4],
      iconEmojiId: undefined,
      title: 'Roadmap'
    });
    expect(close).toHaveBeenCalledOnce();
    expect(openTopic).toHaveBeenCalledWith(11, 19);
    controller.dispose();
  });

  it('compiles EditTopicTab.vue as Pure Vapor + Pug with zero template errors and no hardcoded sparkle preview', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/vueTabs/EditTopicTab.vue'), 'utf8');
    expect(source).not.toContain("'✨'");
    const {descriptor, errors} = parse(source, {filename: 'EditTopicTab.vue'});
    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(descriptor.template?.lang).toBe('pug');
    expect(compileScript(descriptor, {id: 'edit-topic-tab'}).content).toBeTruthy();
    const tpl = compileTemplate({
      source: descriptor.template.content,
      filename: 'EditTopicTab.vue',
      id: 'edit-topic-tab',
      preprocessLang: 'pug',
      compilerOptions: {mode: 'module', vapor: true}
    });
    expect(tpl.errors).toEqual([]);
  });
});
