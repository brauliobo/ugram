import '@helpers/peerIdPolyfill';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import type AppSelectPeers from '@components/appSelectPeers';
import type {Middleware} from '@helpers/middleware';
import type {ChannelParticipant} from '@layer';
import type {AdministratorsSource} from '@components/sidebarRight/tabs/administratorsSource';

vi.mock('@components/sidebarRight/tabs/chatAdministratorsSource', () => ({default: vi.fn()}));
vi.mock('@components/sidebarRight/tabs/communityAdministratorsSource', () => ({default: vi.fn()}));

import {
  createChatAdministratorsController,
  type ChatAdministratorsTabBridge
} from '@components/vueTabs/chatAdministratorsModel';

function makeParticipant(userId = 20 as UserId): ChannelParticipant.channelParticipantAdmin {
  return {
    _: 'channelParticipantAdmin',
    pFlags: {can_edit: true},
    user_id: userId,
    promoted_by: 1 as UserId,
    date: 1,
    admin_rights: {_: 'chatAdminRights', pFlags: {change_info: true}}
  };
}

function makeSelector(participant: ChannelParticipant.channelParticipantAdmin) {
  const element = document.createElement('div');
  const selector = {
    container: document.createElement('div'),
    destroy: vi.fn(),
    deletePeerId: vi.fn(),
    getElementByKey: vi.fn(() => undefined),
    participants: new Map([[participant.user_id.toPeerId(false), participant]]),
    renderResultsFunc: vi.fn(async() => undefined),
    scrollable: {container: document.createElement('div')},
    element
  } as unknown as AppSelectPeers;
  return selector;
}

function makeTab(middleware: () => boolean): ChatAdministratorsTabBridge {
  return {
    header: document.createElement('div'),
    container: document.createElement('div'),
    content: document.createElement('div'),
    middleware: middleware as unknown as Middleware,
    managers: {} as ChatAdministratorsTabBridge['managers'],
    slider: {} as ChatAdministratorsTabBridge['slider'],
    close: vi.fn(() => true),
    setConfirmationGuard: vi.fn()
  };
}

describe('chat administrators controller', () => {
  let participant: ChannelParticipant.channelParticipantAdmin;
  let selector: AppSelectPeers;
  let source: AdministratorsSource;
  let openPermissions: ReturnType<typeof vi.fn<AdministratorsSource['openPermissions']>>;
  let toggleAntiSpam: ReturnType<typeof vi.fn<(checked: boolean) => Promise<unknown>>>;

  beforeEach(() => {
    participant = makeParticipant();
    selector = makeSelector(participant);
    openPermissions = vi.fn();
    toggleAntiSpam = vi.fn(async() => undefined);
    source = {
      canAddAdmins: true,
      antiSpam: {checked: true, disabled: false, toggle: toggleAntiSpam},
      createSelector: vi.fn(() => ({selector, loadPromise: Promise.resolve()})),
      openAddAdmin: vi.fn((open) => open(participant)),
      openPermissions
    };
  });

  it('loads the source, routes promotion navigation, and cleans the selector', async() => {
    const tab = makeTab(() => true);
    const controller = createChatAdministratorsController({
      tab,
      payload: {chatId: 10 as ChatId},
      sourceFactories: {
        chat: vi.fn(async() => source),
        community: vi.fn()
      }
    });

    await controller.start();
    expect(controller.getSnapshot()).toMatchObject({
      canAddAdmins: true,
      antiSpamChecked: true,
      isReady: true
    });

    controller.openPermissions(participant.user_id.toPeerId(false));
    controller.openAddAdmin();
    expect(openPermissions).toHaveBeenCalledTimes(2);
    expect(openPermissions.mock.calls[0][0]).toMatchObject({
      participantId: participant.user_id.toPeerId(false),
      participant
    });

    controller.dispose();
    expect(selector.destroy).toHaveBeenCalledOnce();
    expect(tab.container.classList).not.toContain('chat-administrators-container');
  });

  it('optimistically toggles anti-spam and rolls back manager failures', async() => {
    const tab = makeTab(() => true);
    const controller = createChatAdministratorsController({
      tab,
      payload: {chatId: 10 as ChatId},
      sourceFactories: {chat: vi.fn(async() => source), community: vi.fn()}
    });
    await controller.start();

    expect(await controller.toggleAntiSpam(false)).toBe(true);
    expect(toggleAntiSpam).toHaveBeenCalledWith(false);
    expect(controller.getSnapshot().antiSpamChecked).toBe(false);

    toggleAntiSpam.mockRejectedValueOnce(new Error('failed'));
    expect(await controller.toggleAntiSpam(true)).toBe(false);
    expect(controller.getSnapshot().antiSpamChecked).toBe(false);
  });

  it('does not finish loading after the tab middleware has been cleaned', async() => {
    let alive = true;
    let resolveSource: (source: AdministratorsSource) => void;
    const sourcePromise = new Promise<AdministratorsSource>((resolve) => {
      resolveSource = resolve;
    });
    const tab = makeTab(() => alive);
    const controller = createChatAdministratorsController({
      tab,
      payload: {communityId: 10 as ChatId},
      sourceFactories: {
        chat: vi.fn(),
        community: vi.fn(() => sourcePromise)
      }
    });

    const start = controller.start();
    alive = false;
    resolveSource(source);
    await start;

    expect(source.createSelector).not.toHaveBeenCalled();
    controller.dispose();
    expect(selector.destroy).not.toHaveBeenCalled();
  });
});
