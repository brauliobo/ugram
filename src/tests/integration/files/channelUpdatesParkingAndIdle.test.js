import {chatWithBob, openChat} from '../chat';

it('stops channel difference polling when warm-parked or idle and resumes when returning', async() => {
  const {server, user} = await chatWithBob((world, _alice, bob) => {
    const pubnews = world.addChannel({
      title: 'Public News',
      username: 'pubnews',
      creator: bob.id,
      members: [bob.id]
    });
    world.send(bob.id, pubnews.peer, {text: 'Channel announcement'});
  });

  await openChat(user, 'Bob');

  // Open the unjoined channel via global search -> initial updates.getChannelDifference fires.
  const firstDiff = server.request('updates.getChannelDifference');
  await user.type('.sidebar-header .input-search-input', 'pubnews');
  await user.click('.chatlist-chat', 'Public News');
  await user.see('.chat.active .bubble .translatable-message', 'Channel announcement');
  await firstDiff;

  vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout', 'Date'], shouldAdvanceTime: true});
  try {
    // 1. Switch to Bob -> warm-parks Public News; advancing past poll interval emits no difference calls.
    await user.click('.chatlist-chat', 'Bob');
    await user.see('.chat.active .bubble .translatable-message', 'Hello Alice');
    await user.see('.chat.is-warm-parked');
    const countWhileParked = server.requestsOf('updates.getChannelDifference').length;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(server.requestsOf('updates.getChannelDifference')).toHaveLength(countWhileParked);

    // 2. Return to Public News (unparks) -> difference polling resumes.
    const resumeDiff = server.request(
      'updates.getChannelDifference',
      (_params, req) => server.requestsOf('updates.getChannelDifference').indexOf(req) >= countWhileParked
    );
    await user.type('.sidebar-header .input-search-input', 'pubnews');
    await user.click('.chatlist-chat', 'Public News');
    await user.see('.chat.active .bubble .translatable-message', 'Channel announcement');
    await resumeDiff;

    // 3. Make tab idle -> advancing past poll interval emits no difference calls.
    window.dispatchEvent(new Event('blur'));
    const countWhileIdle = server.requestsOf('updates.getChannelDifference').length;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(server.requestsOf('updates.getChannelDifference')).toHaveLength(countWhileIdle);

    // 4. Focus tab again -> difference polling resumes.
    const wakeDiff = server.request(
      'updates.getChannelDifference',
      (_params, req) => server.requestsOf('updates.getChannelDifference').indexOf(req) >= countWhileIdle
    );
    window.dispatchEvent(new Event('focus'));
    await wakeDiff;
  } finally {
    vi.useRealTimers();
  }
});
