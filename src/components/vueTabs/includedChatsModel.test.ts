import {vi} from 'vitest';
import type {InputPeer, DialogFilter} from '@layer';
import {
  createIncludedChatsController,
  type IncludedChatsFilter,
  type IncludedChatsSelectionKey
} from '@components/vueTabs/includedChatsModel';

function inputPeer(id: number) {
  return {_: 'inputPeerUser', user_id: id, access_hash: id} as unknown as InputPeer;
}

function filter(): IncludedChatsFilter {
  return {
    _: 'dialogFilter',
    id: 4,
    title: {_: 'textWithEntities', text: 'Folder', entities: []},
    pFlags: {contacts: true, exclude_muted: true},
    pinned_peers: [inputPeer(1), inputPeer(2)],
    include_peers: [inputPeer(1)],
    exclude_peers: [inputPeer(3)],
    pinnedPeerIds: [1 as PeerId, 2 as PeerId],
    includePeerIds: [1 as PeerId],
    excludePeerIds: [3 as PeerId]
  } as DialogFilter.dialogFilter;
}

function createController(type: 'included' | 'excluded', options?: Partial<Parameters<typeof createIncludedChatsController>[0]>) {
  const saved: IncludedChatsFilter[] = [];
  const controller = createIncludedChatsController({
    filter: filter(),
    type,
    limit: 10,
    getInputPeerById: async(id) => inputPeer(id),
    onSetFilter: (nextFilter) => saved.push(nextFilter),
    ...options
  });
  return {controller, saved};
}

describe('included chats controller', () => {
  it('mutates included peers, categories, pins, and opposite exclusions', async() => {
    const {controller, saved} = createController('included');
    controller.setPeerSelection([1 as PeerId, 3 as PeerId]);
    controller.toggle('contacts');
    controller.toggle('groups');

    const result = await controller.save();

    expect(saved).toHaveLength(1);
    expect(result.includePeerIds).toEqual([1, 3]);
    expect(result.include_peers).toEqual([inputPeer(1), inputPeer(3)]);
    expect(result.excludePeerIds).toEqual([]);
    expect(result.exclude_peers).toEqual([]);
    expect(result.pinnedPeerIds).toEqual([1]);
    expect(result.pinned_peers).toEqual([inputPeer(1)]);
    expect(result.pFlags).toEqual({exclude_muted: true, groups: true});
  });

  it('mutates excluded peers and only replaces excluded categories', async() => {
    const {controller} = createController('excluded');
    controller.setPeerSelection([2 as PeerId, 4 as PeerId]);
    controller.toggle('exclude_read');

    const result = await controller.save();

    expect(result.excludePeerIds).toEqual([2, 4]);
    expect(result.exclude_peers).toEqual([inputPeer(2), inputPeer(4)]);
    expect(result.includePeerIds).toEqual([1]);
    expect(result.include_peers).toEqual([inputPeer(1)]);
    expect(result.pinnedPeerIds).toEqual([1]);
    expect(result.pinned_peers).toEqual([inputPeer(1)]);
    expect(result.pFlags).toEqual({contacts: true, exclude_muted: true, exclude_read: true});
  });

  it('normalizes selector keys and enforces the folder peer limit after initial peers', () => {
    const onLimitReached = vi.fn();
    const {controller} = createController('included', {limit: 1, onLimitReached});
    const snapshots: IncludedChatsSelectionKey[][] = [];
    controller.subscribe((snapshot) => snapshots.push(snapshot.selected));

    expect(controller.canSelect('2')).toBe(false);
    expect(controller.toggle('2')).toBe(false);
    expect(onLimitReached).toHaveBeenCalledOnce();

    controller.toggle(1 as PeerId);
    expect(controller.toggle('-2')).toBe(true);
    expect(controller.getSnapshot().peerIds).toEqual([-2]);
    expect(snapshots[snapshots.length - 1]).toEqual(['contacts', -2]);
  });
});
