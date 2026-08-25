import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, test} from 'vitest';
import {resolveAdminLogEntryModel, supportedAdminLogActionTypes} from './logEntryModel';

const channelId = 99;
const actorId = 7;
const userId = (value) => ({toPeerId: () => value});
const event = (action, overrides = {}) => ({
  id: 500,
  user_id: actorId,
  date: 1_725_000_000,
  action,
  ...overrides
});
const resolveEntry = (action, options = {}) => resolveAdminLogEntryModel({
  channelId,
  event: event(action),
  ...options
});
const message = (id, value, entities = [], photoId) => ({
  _: 'message',
  id,
  message: value,
  entities,
  pFlags: {},
  media: photoId ? {_: 'messageMediaPhoto', photo: {_: 'photo', id: photoId}} : undefined
});

describe('admin recent actions neutral entry model', () => {
  test('describes actor, localized action, timestamp, ordering and navigation without render functions', () => {
    const model = resolveEntry({
      _: 'channelAdminLogEventActionChangeTitle',
      prev_value: 'Before',
      new_value: 'After'
    });

    expect(model).toMatchObject({
      id: 500,
      actionType: 'channelAdminLogEventActionChangeTitle',
      group: 'info',
      icon: 'info',
      actor: {peerId: actorId},
      actionText: {kind: 'i18n', key: 'AdminRecentActionMessage.ChangeTitleGroup', entities: []},
      timestamp: 1_725_000_000
    });
    expect(model.expandable[0]).toMatchObject({
      kind: 'diff',
      added: [{kind: 'plain', text: 'After'}],
      removed: [{kind: 'plain', text: 'Before'}]
    });
    expect(model.navigationIntents[0]).toEqual({
      type: 'open-participant-permissions',
      channelId,
      peerId: actorId
    });
    expect(structuredClone(model)).toEqual(model);
    expect(JSON.stringify(model)).not.toContain('function');
  });

  test('preserves broadcast localization variants', () => {
    const model = resolveEntry({
      _: 'channelAdminLogEventActionChangeAbout',
      prev_value: 'Old',
      new_value: 'New'
    }, {isBroadcast: true});
    expect(model.actionText.key).toBe('AdminRecentActionMessage.ChangeAboutChannel');
  });

  test('preserves rich-text entities, media changes and preview intent ordering for edits', () => {
    const entity = {_: 'messageEntityBold', offset: 0, length: 3};
    const model = resolveEntry({
      _: 'channelAdminLogEventActionEditMessage',
      prev_message: message(12, 'Old', [], 1),
      new_message: message(12, 'New', [entity], 2)
    });

    expect(model.expandable.map(({kind}) => kind)).toEqual(['diff', 'diff', 'message-preview', 'message-preview']);
    expect(model.expandable[1].added[0]).toEqual({kind: 'rich-text', text: 'New', entities: [entity]});
    expect(model.navigationIntents.slice(1).map(({type}) => type)).toEqual(['open-log-message', 'open-log-message']);
    expect(model.targets.filter(({kind}) => kind === 'message')).toHaveLength(2);
  });

  test('closes deleted polls in the detached descriptor without mutating the event', () => {
    const deleted = message(13, 'Poll');
    deleted.media = {_: 'messageMediaPoll', poll: {_: 'poll', pFlags: {}}};
    const model = resolveEntry({_: 'channelAdminLogEventActionDeleteMessage', message: deleted});
    const preview = model.expandable.find(({kind}) => kind === 'message-preview');

    expect(preview.message.media.poll.pFlags.closed).toBe(true);
    expect(deleted.media.poll.pFlags.closed).toBeUndefined();
    expect(preview.intent).toMatchObject({type: 'open-log-message', channelId});
  });

  test('describes participant permission variants and peer navigation', () => {
    const model = resolveEntry({
      _: 'channelAdminLogEventActionParticipantToggleAdmin',
      prev_participant: {_: 'channelParticipant', user_id: userId(17)},
      new_participant: {
        _: 'channelParticipantAdmin',
        user_id: userId(17),
        admin_rights: {pFlags: {delete_messages: true, manage_topics: true}}
      }
    });

    expect(model.expandable[0]).toMatchObject({kind: 'peer', peerId: 17});
    expect(model.expandable[1].added.map(({key}) => key)).toEqual([
      'EditAdminGroupDeleteMessages',
      'ManageTopicsPermission'
    ]);
    expect(model.navigationIntents.at(-1)).toMatchObject({
      type: 'open-participant-permissions',
      peerId: 17
    });
  });

  test('preserves inverted restriction semantics after removing channel defaults', () => {
    const model = resolveEntry({
      _: 'channelAdminLogEventActionParticipantToggleBan',
      prev_participant: {
        _: 'channelParticipantBanned',
        peer: {_: 'peerUser', user_id: userId(18)},
        banned_rights: {pFlags: {send_plain: true, send_media: true}}
      },
      new_participant: {
        _: 'channelParticipantBanned',
        peer: {_: 'peerUser', user_id: userId(18)},
        banned_rights: {pFlags: {send_media: true}}
      }
    }, {
      channel: {_: 'channel', default_banned_rights: {pFlags: {send_media: true}}}
    });
    const permissions = model.expandable.find(({kind}) => kind === 'diff');

    expect(model.actionText.key).toBe('AdminRecentActionMessage.ParticipantPermissionsToggled');
    expect(permissions.added.map(({key}) => key)).toEqual(['UserRestrictionsSend']);
    expect(permissions.removed).toEqual([]);
  });

  test('describes topics, invite links and durations as serializable content', () => {
    const topicModel = resolveEntry({
      _: 'channelAdminLogEventActionEditTopic',
      prev_topic: {_: 'forumTopic', id: 1, title: 'Old'},
      new_topic: {_: 'forumTopic', id: 1, title: 'New'}
    });
    const inviteModel = resolveEntry({
      _: 'channelAdminLogEventActionExportedInviteEdit',
      new_invite: {_: 'chatInviteExported', link: 'https://t.me/+fixture'}
    });
    const durationModel = resolveEntry({_: 'channelAdminLogEventActionToggleSlowMode', new_value: 120});

    expect(topicModel.expandable[0]).toMatchObject({
      kind: 'diff',
      added: [{kind: 'topic', topic: {title: 'New'}}],
      removed: [{kind: 'topic', topic: {title: 'Old'}}]
    });
    expect(inviteModel.expandable[0]).toMatchObject({kind: 'key-value', value: {text: 'https://t.me/+fixture'}});
    expect(durationModel.expandable[0].value).toEqual({
      kind: 'duration',
      parts: [{key: 'Minutes', value: 2}]
    });
  });

  test('returns null for unsupported actions and exposes the complete action contract', () => {
    expect(resolveEntry({_: 'channelAdminLogEventActionUnknown'})).toBeNull();
    expect(supportedAdminLogActionTypes).toHaveLength(52);
    expect(new Set(supportedAdminLogActionTypes)).toHaveLength(52);
    expect(supportedAdminLogActionTypes).toEqual(expect.arrayContaining([
      'channelAdminLogEventActionUpdatePinned',
      'channelAdminLogEventActionParticipantToggleAdmin',
      'channelAdminLogEventActionEditTopic',
      'channelAdminLogEventActionToggleAutotranslation'
    ]));
  });

  test('keeps model ownership free of Solid, DOM, localization rendering and UI navigation', () => {
    const source = readFileSync(resolve('src/components/sidebarRight/tabs/adminRecentActions/logEntryModel.js'), 'utf8');
    const primitives = readFileSync(resolve('src/components/sidebarRight/tabs/adminRecentActions/logEntryPrimitives.js'), 'utf8');
    const adapter = readFileSync(resolve('src/components/sidebarRight/tabs/adminRecentActions/logEntriesResolver.jsx'), 'utf8');
    const presentation = readFileSync(resolve('src/components/vueTabs/adminRecentActionsPresentation.js'), 'utf8');
    const registry = readFileSync(resolve('src/components/solidJsTabs/tabs.js'), 'utf8');
    const vueTab = readFileSync(resolve('src/components/vueTabs/AdminRecentActionsTab.vue'), 'utf8');
    const vueValue = readFileSync(resolve('src/components/vueTabs/AdminRecentActionsValue.vue'), 'utf8');

    expect(source).not.toMatch(/solid-js|@helpers\/solid|document\.|HTMLElement|wrapRichText|i18n\(/);
    expect(source).not.toMatch(/appImManager|openUserPermissionsTab|render\(/);
    expect(primitives).not.toMatch(/solid-js|@helpers\/solid|document\.|HTMLElement/);
    expect(adapter).toContain('@components/sidebarRight/tabs/adminRecentActions/logEntryModel');
    expect(adapter).toContain('resolveAdminLogEntryModel(args)');
    expect(presentation).toContain("from '@stores/peers'");
    expect(presentation).toContain("from '@stores/fullPeers'");
    expect(presentation).not.toMatch(/solid-js|@helpers\/solid|apiManagerProxy|appImManager|openUserPermissionsTab/);
    expect(registry).not.toContain('adminRecentActionsBridge');
    expect(vueTab).not.toMatch(/ButtonIcon|renderPeerTitle|append\(|bridge/);
    expect(vueValue).toContain('template lang="pug"');
    expect(vueValue).toContain("value?.kind === 'diff'");
    expect(vueValue).toContain("value?.kind === 'message-preview'");
  });
});
