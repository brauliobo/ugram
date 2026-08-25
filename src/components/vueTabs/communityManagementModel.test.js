var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@helpers/peerIdPolyfill';
import { createCommunityCandidatesController, createCommunityCreateController, createCommunityPendingRequestsController, filterCommunityCandidates, getCommunityEditChanges, getCommunityPeerPresentation, validateCommunityTitle } from '@components/vueTabs/communityManagementModel';
function channel(id, title, broadcast = false) {
    return {
        _: 'channel',
        id: id,
        access_hash: id,
        title,
        photo: { _: 'chatPhotoEmpty' },
        date: 1,
        pFlags: { megagroup: !broadcast, broadcast }
    };
}
function bot(id, username) {
    return {
        _: 'user',
        id: id,
        first_name: 'Community',
        last_name: 'Bot',
        username,
        pFlags: { bot: true }
    };
}
function request(channelId) {
    return {
        _: 'communityPeerRequest',
        pFlags: { visible: true },
        peer: { _: 'peerChannel', channel_id: channelId },
        requested_by: 7,
        date: 1
    };
}
describe('community management model', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });
    it('keeps peer-specific copy aligned with the linked peer kind', () => {
        expect(getCommunityPeerPresentation(bot(1, 'helper')).titleKey)
            .toBe('Community.AddBot');
        expect(getCommunityPeerPresentation(channel(2, 'News', true)).descriptionKey)
            .toBe('Community.ChannelDescription');
        expect(getCommunityPeerPresentation(channel(3, 'Group')).addedKey)
            .toBe('Community.GroupAdded');
    });
    it('filters candidate chats and bots using the same normalized query', () => {
        const result = filterCommunityCandidates([channel(10, 'Design Team'), channel(11, 'Announcements', true)], [bot(12, 'design_helper'), bot(13, 'billing')], ' DESIGN ');
        expect(result).toEqual([
            10..toPeerId(true),
            12..toPeerId(false)
        ]);
    });
    it('publishes native candidate loading and search state', () => __awaiter(void 0, void 0, void 0, function* () {
        const controller = createCommunityCandidatesController({
            managers: {
                getChatsToAdd: vi.fn().mockResolvedValue([channel(10, 'Design Team')]),
                getBotsToAdd: vi.fn().mockResolvedValue([bot(12, 'design_helper'), bot(13, 'billing')])
            }
        });
        const snapshots = [];
        controller.subscribe((snapshot) => snapshots.push(snapshot));
        yield controller.load();
        controller.search('billing');
        expect(snapshots.at(-1)).toEqual({
            peerIds: [13..toPeerId(false)],
            isLoading: false,
            isReady: true,
            error: undefined
        });
        controller.dispose();
    }));
    it('validates community names and reports edit dirty state by permission', () => {
        expect(validateCommunityTitle('  Community  ')).toBe(true);
        expect(validateCommunityTitle('')).toBe(false);
        expect(getCommunityEditChanges({
            title: 'Changed',
            savedTitle: 'Original',
            mode: 'all',
            savedMode: 'all',
            hasAvatarPreview: false,
            permissions: { canEditInfo: false, canManageChats: true, canDeleteCommunity: false }
        })).toEqual({ dirty: false, canSave: false });
    });
    it('creates a community, persists initial fields, then opens edit', () => __awaiter(void 0, void 0, void 0, function* () {
        const createCommunity = vi.fn().mockResolvedValue(50);
        const editTitle = vi.fn().mockResolvedValue(undefined);
        const editDefaultBannedRightsMode = vi.fn().mockResolvedValue(undefined);
        const openEditCommunity = vi.fn().mockResolvedValue(undefined);
        const notify = vi.fn();
        const controller = createCommunityCreateController({
            peerId: 20..toPeerId(true),
            managers: {
                createCommunity,
                togglePeerLink: vi.fn().mockResolvedValue({ status: 'linked' }),
                editDefaultBannedRightsMode,
                appChatsManager: {
                    editTitle,
                    editPhoto: vi.fn()
                }
            },
            isAlive: () => true,
            openEditCommunity,
            notify
        });
        yield expect(controller.submit({
            title: '  New community  ',
            visibility: 'visible',
            mode: 'admins',
            hasAvatarPreview: false
        })).resolves.toBe(true);
        expect(createCommunity).toHaveBeenCalledWith({
            title: 'New community',
            peerId: 20..toPeerId(true),
            hidden: false
        });
        expect(editTitle).not.toHaveBeenCalled();
        expect(editDefaultBannedRightsMode).toHaveBeenCalledWith(50, 'admins');
        expect(openEditCommunity).toHaveBeenCalledWith(50);
        expect(notify).toHaveBeenCalledWith('Community.Created');
    }));
    it('flushes a staged pending request before bulk approval', () => __awaiter(void 0, void 0, void 0, function* () {
        const pending = request(30);
        const order = [];
        const controller = createCommunityPendingRequestsController({
            communityId: 40,
            managers: {
                getPeerLinkRequests: vi.fn().mockResolvedValue({
                    requests: [pending],
                    total_count: 1,
                    next_offset: ''
                }),
                togglePeerLinkRequestApproval: vi.fn().mockImplementation(() => __awaiter(void 0, void 0, void 0, function* () {
                    order.push('single');
                })),
                toggleAllPeerLinkRequestApproval: vi.fn().mockImplementation(() => __awaiter(void 0, void 0, void 0, function* () {
                    order.push('all');
                })),
                appChatsManager: {
                    getChat: vi.fn().mockResolvedValue({
                        _: 'community',
                        id: 40,
                        title: 'Community',
                        pFlags: {},
                        default_banned_rights: { _: 'chatBannedRights', pFlags: {} }
                    })
                }
            },
            confirmAll: () => __awaiter(void 0, void 0, void 0, function* () { return true; }),
            showUndo: () => { },
            showError: () => __awaiter(void 0, void 0, void 0, function* () { }),
            notify: vi.fn(),
            close: vi.fn()
        });
        yield controller.start();
        controller.stage(pending, false);
        yield controller.applyAll(false);
        expect(order).toEqual(['single', 'all']);
    }));
});
