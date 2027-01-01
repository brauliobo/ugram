import {boot} from '../app';
import {openChat} from '../chat';
import {all, until} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {attachPollToMessage, createPollRecord, pollResultsView, pollView} from '../../telegramApi/world/contentPolls';

it('M16b: answers a quiz for its explanation and shows country and subscriber restriction notices', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  alice.country = 'DE';

  const team = server.world.addGroup({title: 'Team', creator: alice, members: [bob]});
  server.world.send(bob.id, team.peer, {text: 'Ready for quiz'});

  const quizRecord = createPollRecord(server.world, bob.id, team.peer, {
    _: 'inputMediaPoll',
    poll: {
      _: 'poll',
      id: '0',
      pFlags: {quiz: true, revoting_disabled: true},
      question: {_: 'textWithEntities', text: 'Capital of France?', entities: []},
      answers: [
        {_: 'pollAnswer', text: {_: 'textWithEntities', text: 'Paris', entities: []}, option: new Uint8Array([48])},
        {_: 'pollAnswer', text: {_: 'textWithEntities', text: 'Berlin', entities: []}, option: new Uint8Array([49])}
      ],
      hash: 0
    },
    correct_answers: [0],
    solution: 'Paris is the capital!',
    solution_entities: []
  });
  const quizMsg = server.world.send(bob.id, team.peer, {
    media: {_: 'messageMediaPoll', pFlags: {}, poll: pollView(server.world, bob.id, quizRecord), results: pollResultsView(server.world, bob.id, quizRecord)}
  }).message;
  attachPollToMessage(server.world, quizRecord, quizMsg);

  const countryRestrictedRecord = createPollRecord(server.world, bob.id, team.peer, {
    _: 'inputMediaPoll',
    poll: {
      _: 'poll',
      id: '0',
      pFlags: {},
      question: {_: 'textWithEntities', text: 'US meetup?', entities: []},
      answers: [
        {_: 'pollAnswer', text: {_: 'textWithEntities', text: 'Yes', entities: []}, option: new Uint8Array([48])},
        {_: 'pollAnswer', text: {_: 'textWithEntities', text: 'No', entities: []}, option: new Uint8Array([49])}
      ],
      countries_iso2: ['US'],
      hash: 0
    }
  });
  const countryRestrictedMsg = server.world.send(bob.id, team.peer, {
    media: {_: 'messageMediaPoll', pFlags: {}, poll: pollView(server.world, bob.id, countryRestrictedRecord), results: pollResultsView(server.world, bob.id, countryRestrictedRecord)}
  }).message;
  attachPollToMessage(server.world, countryRestrictedRecord, countryRestrictedMsg);

  const subscriberRestrictedRecord = createPollRecord(server.world, bob.id, team.peer, {
    _: 'inputMediaPoll',
    poll: {
      _: 'poll',
      id: '0',
      pFlags: {subscribers_only: true},
      question: {_: 'textWithEntities', text: 'VIP vote?', entities: []},
      answers: [
        {_: 'pollAnswer', text: {_: 'textWithEntities', text: 'Count me in', entities: []}, option: new Uint8Array([48])},
        {_: 'pollAnswer', text: {_: 'textWithEntities', text: 'Pass', entities: []}, option: new Uint8Array([49])}
      ],
      hash: 0
    }
  });
  const subscriberRestrictedMsg = server.world.send(bob.id, team.peer, {
    media: {_: 'messageMediaPoll', pFlags: {}, poll: pollView(server.world, bob.id, subscriberRestrictedRecord), results: pollResultsView(server.world, bob.id, subscriberRestrictedRecord)}
  }).message;
  attachPollToMessage(server.world, subscriberRestrictedRecord, subscriberRestrictedMsg);

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'Team');

  const pollBubble = (title) => all('.bubble').find((el) => el.textContent.includes(title));

  // 1. Answer quiz wrongly -> see quiz explanation button and reveal solution text.
  await until(server, 'quiz Berlin button', () => pollBubble('Capital of France?')?.querySelector('button[aria-label="Berlin"]'));
  pollBubble('Capital of France?').querySelector('button[aria-label="Berlin"]').click();
  await until(server, 'quiz explanation lamp button', () => pollBubble('Capital of France?')?.querySelector('.btn-icon'));
  pollBubble('Capital of France?').querySelector('.btn-icon').click();
  await user.see('.poll-message-content', 'Paris is the capital!');

  // 2. Country-restricted poll notice, then dismiss toast before voting on the next poll.
  pollBubble('US meetup?').querySelector('button[aria-label="Yes"]').click();
  await server.request('messages.sendVote', (p) => p.msg_id === countryRestrictedMsg.id);
  await user.see('.toast.is-visible', 'Only users from United States can vote.');
  document.body.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}));
  await user.gone('.toast.is-visible');

  // 3. Subscriber-restricted error notice.
  server.failNext('messages.sendVote', 'POLL_SUBSCRIBERS_ONLY');
  pollBubble('VIP vote?').querySelector('button[aria-label="Count me in"]').click();
  await server.request('messages.sendVote', (p) => p.msg_id === subscriberRestrictedMsg.id);
  await user.see('.toast.is-visible', 'Only subscribers can vote.');
});
