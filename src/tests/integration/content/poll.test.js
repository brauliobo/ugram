import {boot} from '../app';
import {openChat} from '../chat';
import {all, until} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {pollsOf, voteOnPoll} from '../../telegramApi/world/contentPolls';

it('M16a: creates a poll, votes, views results and statistics, retracts, adds an option, and closes it', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const team = server.world.addGroup({title: 'Team', creator: alice, members: [bob]});
  server.world.send(bob.id, team.peer, {text: 'Ready for polls'});

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'Team');

  // 1. Create a public open-answers poll via Attach -> Poll.
  await user.click('.attach-file');
  await user.click('.btn-menu.active .btn-menu-item', 'Poll');
  await user.see('[data-testid="create-poll-question"]');
  await user.type('[data-testid="create-poll-question"]', 'Lunch?');
  await user.type('[data-testid="create-poll-option-0"]', 'Pizza');
  await user.type('[data-testid="create-poll-option-1"]', 'Sushi');
  (await user.see('[data-testid="poll-multiple-answers"]')).click();
  await user.click('[data-testid="create-poll-submit"]');
  await user.gone('[data-testid="create-poll-question"]');

  const sendMediaReq = await server.request('messages.sendMedia', (p) => p.media?._ === 'inputMediaPoll');
  expect(sendMediaReq.params.media.poll.question.text).toBe('Lunch?');

  const pollBubble = (title) => all('.bubble').find((el) => el.textContent.includes(title));
  await until(server, 'Lunch poll rendered', () => pollBubble('Lunch?'));

  // Bob votes Sushi, then Alice votes Pizza -> sees 50% / 50% and View Votes (2).
  const createdRecord = [...pollsOf(server.world).polls.values()]
  .find((r) => r.poll.question.text === 'Lunch?');
  voteOnPoll(server.world, bob.id, createdRecord, [new Uint8Array([49])], (t) => new Error(t));

  await until(server, 'Alice sees Pizza button', () => pollBubble('Lunch?')?.querySelector('button[aria-label="Pizza"]'));
  pollBubble('Lunch?').querySelector('button[aria-label="Pizza"]').click();
  await server.request('messages.sendVote');
  await until(server, 'percentages 50% and View Votes (2)', () => {
    const text = pollBubble('Lunch?')?.textContent || '';
    return text.includes('50%') && text.includes('View Votes (2)');
  });

  // 2. Open Poll Results and Poll Statistics.
  await user.click('.bubble:has(.poll-message-content) button', 'View Votes (2)');
  await user.see('#poll-results-container', 'Alice');
  await user.see('#poll-results-container', 'Bob');

  await user.contextMenu('.poll-message-content', 'Lunch?');
  await user.click('#bubble-contextmenu.active .btn-menu-item', 'View Stats');
  await server.request('stats.getPollStats');
  await server.request('stats.loadAsyncGraph');
  await user.see('.statistics-container');

  // 3. Retract vote, add an option, and stop the poll.
  await user.contextMenu('.poll-message-content', 'Lunch?');
  await user.click('#bubble-contextmenu.active .btn-menu-item', 'Retract Vote');
  const retractReq = await server.request('messages.sendVote', (p) => p.options.length === 0);
  expect(retractReq.params.options).toEqual([]);

  const addOptionInput = await until(server, 'add poll option input', () => {
    return pollBubble('Lunch?')?.querySelector('input[placeholder="Option"]');
  });
  addOptionInput.value = 'Tacos';
  addOptionInput.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'insertText', data: 'Tacos'}));
  addOptionInput.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, cancelable: true, key: 'Enter', code: 'Enter'}));
  await server.request('messages.addPollAnswer');
  await until(server, 'Tacos option rendered', () => pollBubble('Lunch?')?.querySelector('button[aria-label="Tacos"]'));

  await user.contextMenu('.poll-message-content', 'Lunch?');
  await user.click('#bubble-contextmenu.active .btn-menu-item', 'Stop Poll');
  await server.request('messages.editMessage');
  await until(server, 'poll closed Final Results', () => pollBubble('Lunch?')?.textContent.includes('Final Results'));
});
