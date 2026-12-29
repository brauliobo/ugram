import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {
  formatProfileBusinessWorkHours,
  getUserProfileDataCenter,
  getUserProfileDialogCapabilities,
  getUserProfileDialogEntries,
  getUserProfileDialogSnapshot,
  ProfileDialogSection
} from '@components/profile/userProfileDialogModel';
import {
  createUserProfileDialogController,
  createUserProfileDialogViewController,
  getUserProfileDialogMoreActions
} from '@components/profile/userProfileDialogController';

describe('user profile dialog model', () => {
  const peerId = 42;
  const myId = 7;

  test('exposes regular contact actions supported by the full user', () => {
    expect(getUserProfileDialogCapabilities({
      peerId,
      myId,
      user: {phone: '15551234567', pFlags: {}},
      fullUser: {pFlags: {phone_calls_available: true}},
      isContact: true
    })).toEqual({
      addContact: false,
      block: true,
      call: true,
      editContact: true,
      message: true,
      report: true,
      shareContact: true,
      unblock: false
    });
  });

  test('hides inapplicable self, bot, support and private-call actions', () => {
    expect(getUserProfileDialogCapabilities({
      peerId: myId,
      myId,
      user: {phone: '1', pFlags: {}},
      fullUser: {pFlags: {phone_calls_available: true}},
      isContact: true
    })).toMatchObject({block: false, call: false, message: false, report: false});

    expect(getUserProfileDialogCapabilities({
      peerId,
      myId,
      user: {pFlags: {bot: true}},
      fullUser: {pFlags: {phone_calls_available: true}},
      isContact: false
    })).toMatchObject({addContact: false, call: false, shareContact: false});

    expect(getUserProfileDialogCapabilities({
      peerId,
      myId,
      user: {pFlags: {support: true}},
      fullUser: {pFlags: {phone_calls_available: true, phone_calls_private: true}},
      isContact: false
    })).toMatchObject({block: false, call: false, report: false});
  });

  test('switches destructive action when the user is blocked', () => {
    expect(getUserProfileDialogCapabilities({
      peerId,
      myId,
      user: {pFlags: {}},
      fullUser: {pFlags: {blocked: true}},
      isContact: false
    })).toMatchObject({block: false, unblock: true});
  });

  test('models posts, shared media and common groups with absence rules', () => {
    expect(getUserProfileDialogEntries({
      fullUser: {
        pFlags: {stories_pinned_available: true},
        stories: {stories: [{id: 1}, {id: 2}]},
        common_chats_count: 3
      },
      mediaCount: 8
    })).toEqual([{
      count: 2,
      section: ProfileDialogSection.posts,
      visible: true
    }, {
      count: 8,
      section: ProfileDialogSection.sharedMedia,
      visible: true
    }, {
      count: 3,
      section: ProfileDialogSection.commonGroups,
      visible: true
    }]);

    expect(getUserProfileDialogEntries({fullUser: {pFlags: {}}, mediaCount: undefined}))
      .toEqual([
        {count: 0, section: ProfileDialogSection.posts, visible: false},
        {count: undefined, section: ProfileDialogSection.sharedMedia, visible: false},
        {count: 0, section: ProfileDialogSection.commonGroups, visible: false}
      ]);
  });

  test('prefers the full profile data center and falls back to the user photo', () => {
    expect(getUserProfileDataCenter({photo: {dc_id: 2}}, {profile_photo: {dc_id: 4}})).toBe(4);
    expect(getUserProfileDataCenter({photo: {dc_id: 2}}, {})).toBe(2);
    expect(getUserProfileDataCenter({}, {})).toBeUndefined();
  });

  test('normalizes profile detail sections for the Vapor surface', () => {
    const snapshot = getUserProfileDialogSnapshot({
      fullUser: {
        about: 'About Selma',
        birthday: {day: 14, month: 4, year: 1992},
        common_chats_count: 3,
        location: {address: 'Recife, Brazil'},
        note: 'Remember the conference',
        pinned_gifts: [{id: 41, saved: {pFlags: {pinned_to_top: true}}}],
        saved_music: {
          attributes: [{_: 'documentAttributeAudio', performer: 'Ugram', title: 'Profile theme'}]
        },
        stories: {count: 2, stories: [{id: 1}, {id: 2}]}
      },
      isContact: true,
      mediaCount: 8,
      muted: false,
      myId: 7,
      name: 'Selma Santos',
      peerId: 42,
      phone: '+1 555 123 4567',
      status: 'online',
      user: {
        _: 'user',
        id: 42,
        phone: '15551234567',
        usernames: [{username: 'selma_santos', pFlags: {active: true}}]
      },
      username: '@selma_santos'
    });

    expect(snapshot).toMatchObject({
      about: 'About Selma',
      contactNote: 'Remember the conference',
      hasSavedMusic: true,
      location: 'Recife, Brazil',
      pinnedGifts: [{id: 41}],
      postsCount: 2,
      stories: [{id: 2}, {id: 1}],
      username: '@selma_santos'
    });
    expect(snapshot.birthday).toMatchObject({isToday: false});
    expect(snapshot.birthday.label).toEqual(expect.any(String));
    expect(snapshot.music).toMatchObject({label: 'Ugram — Profile theme'});
  });

  test('exposes pinnedGifts override, headerStyle, starsRating, businessWorkHours, peerIdDisplay, and user', () => {
    const user = {
      _: 'user',
      emoji_status: {
        _: 'emojiStatusCollectible',
        center_color: 0x112233,
        edge_color: 0x445566
      },
      id: 42,
      pFlags: {premium: true, verified: true},
      photo: {_: 'userProfilePhoto', dc_id: 2, photo_id: 'p1'}
    };
    const snapshot = getUserProfileDialogSnapshot({
      appSettings: {showPeerIds: true},
      fullUser: {
        business_work_hours: {
          timezone_id: 'UTC',
          weekly_open: [
            {start_minute: 9 * 60, end_minute: 17 * 60}
          ]
        },
        profile_photo: {dc_id: 4},
        stars_rating: {level: 7, stars: 1500}
      },
      isContact: false,
      muted: false,
      myId: 7,
      name: 'Selma Santos',
      peerId: 42,
      pinnedGifts: [
        {id: 77, saved: {pFlags: {pinned_to_top: true}}},
        {id: 78, saved: {pFlags: {}}}
      ],
      status: 'online',
      user
    });

    expect(snapshot.user).toBe(user);
    expect(snapshot.headerStyle).toEqual({
      background: 'radial-gradient(farthest-side at 50% var(--profile-avatar-center-y, 92px), #112233, #445566)'
    });
    expect(snapshot.starsRating).toEqual({level: 7, stars: 1500});
    expect(snapshot.pinnedGifts).toEqual([{id: 77, saved: {pFlags: {pinned_to_top: true}}}]);
    expect(snapshot.peerIdDisplay).toEqual({dcId: 2, id: '42'});
    expect(snapshot.dataCenter).toBe(4);
    expect(snapshot.businessWorkHours).toMatchObject({
      summary: '1/7 days',
      timezoneId: 'UTC'
    });
    expect(snapshot.businessWorkHours.days[0]).toMatchObject({
      enabled: true,
      hours: '09:00 – 17:00',
      label: 'Monday'
    });
  });

  test('computes open/closed state for business work hours deterministically', () => {
    const mondayTenUtc = new Date(Date.UTC(2026, 0, 5, 10, 0));
    const mondayLateUtc = new Date(Date.UTC(2026, 0, 5, 22, 0));
    const hours = {
      timezone_id: 'UTC',
      weekly_open: [{start_minute: 9 * 60, end_minute: 17 * 60}]
    };

    expect(formatProfileBusinessWorkHours(hours, mondayTenUtc)?.isOpenNow).toBe(true);
    expect(formatProfileBusinessWorkHours(hours, mondayLateUtc)?.isOpenNow).toBe(false);
    expect(formatProfileBusinessWorkHours({timezone_id: 'UTC', weekly_open: []}, mondayTenUtc)).toBeUndefined();
  });
});

describe('user profile dialog controller', () => {
  test('keeps destructive and add-contact actions out of More', () => {
    expect(getUserProfileDialogMoreActions()).toEqual([
      {action: 'edit', capability: 'editContact', icon: 'edit', text: 'Edit'},
      {action: 'share', capability: 'shareContact', icon: 'forward', text: 'ShareContact'},
      {action: 'report', capability: 'report', icon: 'flag', text: 'ReportChat'}
    ]);
  });

  test('routes actions through one dependency boundary and closes navigation actions', async() => {
    const calls = [];
    let closes = 0;
    const actions = Object.fromEntries([
      'addContact', 'block', 'call', 'edit', 'message', 'openSection', 'report', 'share', 'toggleMute', 'unblock'
    ].map((action) => [action, (peerId, value) => calls.push({action, peerId, value})]));
    const controller = createUserProfileDialogController({
      peerId: 42,
      close: () => closes++,
      actions
    });

    await controller.message();
    await controller.openSection(ProfileDialogSection.sharedMedia);
    await controller.toggleMute(true);
    await controller.block();

    expect(calls).toEqual([
      {action: 'message', peerId: 42, value: undefined},
      {action: 'openSection', peerId: 42, value: ProfileDialogSection.sharedMedia},
      {action: 'toggleMute', peerId: 42, value: true},
      {action: 'block', peerId: 42, value: undefined}
    ]);
    expect(closes).toBe(2);
  });

  test('publishes loaded state, owns mutable action state and cleans up deterministically', async() => {
    const removeSubscription = vi.fn();
    const actionController = {
      toggleMute: vi.fn(() => Promise.resolve())
    };
    const load = vi.fn(() => Promise.resolve({
      capabilities: {message: true},
      entries: [],
      muted: false,
      peerId: 42
    }));
    const snapshots = [];
    const controller = createUserProfileDialogViewController({
      actionController,
      load,
      peerId: 42,
      subscribe: () => removeSubscription
    });
    const unsubscribe = controller.subscribe((snapshot) => snapshots.push(snapshot));

    await controller.refresh();
    await controller.runAction('toggleMute', true);

    expect(controller.getSnapshot()).toMatchObject({
      loading: false,
      muted: true,
      peerId: 42
    });
    expect(snapshots).toHaveLength(2);
    expect(actionController.toggleMute).toHaveBeenCalledWith(true);

    unsubscribe();
    controller.dispose();
    await controller.refresh();

    expect(removeSubscription).toHaveBeenCalledOnce();
    expect(load).toHaveBeenCalledOnce();
  });

  test('compiles ProfileBadges, UserProfileDialog, and PeerProfileAvatar as pure Vapor Pug', () => {
    for(const relativePath of [
      'src/components/profile/ProfileBadges.vue',
      'src/components/profile/UserProfileDialog.vue',
      'src/components/profile/PeerProfileAvatar.vue'
    ]) {
      const source = readFileSync(resolve(relativePath), 'utf8');
      const {descriptor, errors} = parse(source, {filename: relativePath});
      const script = compileScript(descriptor, {id: relativePath, vapor: true});
      const template = compileTemplate({
        filename: relativePath,
        id: relativePath,
        preprocessLang: descriptor.template.lang,
        source: descriptor.template.content,
        vapor: true
      });
      expect(errors, relativePath).toEqual([]);
      expect(Boolean(descriptor.scriptSetup), relativePath).toBe(true);
      expect(descriptor.template.lang, relativePath).toBe('pug');
      expect(script.content, relativePath).toContain('__vapor: true');
      expect(template.errors, relativePath).toEqual([]);
    }
  });
});
