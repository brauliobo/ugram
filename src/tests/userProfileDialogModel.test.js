import {
  getUserProfileDataCenter,
  getUserProfileDialogCapabilities,
  getUserProfileDialogEntries,
  ProfileDialogSection
} from '@components/profile/userProfileDialogModel';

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
});
