import {boot} from '../app';
import {openChat} from '../chat';
import {all, until} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {pollsOf, voteOnPoll} from '../../telegramApi/world/polls';

it('M16a: creates a multiple-choice poll, votes, views results and statistics, retracts, adds an option, and closes it', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const team = server.world.addGroup({title: 'Team', creator: alice, members: [bob]});
  server.world.send(bob.id, team.peer, {text: 'Ready for polls'});

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'Team');

  // 1. Create a public open-answers multiple-choice poll via Attach -> Poll (multiple answers on by default).
  await user.click('.attach-file');
  await user.click('.btn-menu.active .btn-menu-item', 'Poll');
  await user.see('[data-testid="create-poll-question"]');
  await user.type('[data-testid="create-poll-question"]', 'Lunch?');
  await user.type('[data-testid="create-poll-option-0"]', 'Pizza');
  await user.type('[data-testid="create-poll-option-1"]', 'Sushi');
  await user.click('[data-testid="create-poll-submit"]');
  await user.gone('[data-testid="create-poll-question"]');

  const sendMediaReq = await server.request('messages.sendMedia', (p) => p.media?._ === 'inputMediaPoll');
  expect(sendMediaReq.params.media.poll.question.text).toBe('Lunch?');
  expect(sendMediaReq.params.media.poll.pFlags.multiple_choice).toBe(true);

  const pollBubble = (title) => all('.bubble').find((el) => el.textContent.includes(title));
  await until(server, 'Lunch poll rendered', () => pollBubble('Lunch?'));

  // Bob votes Sushi, then Alice selects Pizza + Sushi (held locally until clicking Vote).
  const createdRecord = [...pollsOf(server.world).polls.values()]
  .find((r) => r.poll.question.text === 'Lunch?');
  voteOnPoll(server.world, bob.id, createdRecord, [new Uint8Array([49])], (t) => new Error(t));

  await until(server, 'Alice sees Pizza button', () => pollBubble('Lunch?')?.querySelector('button[aria-label="Pizza"]'));
  pollBubble('Lunch?').querySelector('button[aria-label="Pizza"]').click();
  expect(server.requestsOf('messages.sendVote')).toHaveLength(0);
  pollBubble('Lunch?').querySelector('button[aria-label="Sushi"]').click();
  expect(server.requestsOf('messages.sendVote')).toHaveLength(0);
  const voteBtn = [...pollBubble('Lunch?').querySelectorAll('button')].find((b) => b.textContent.trim() === 'Vote');
  voteBtn.click();
  const voteReq = await server.request('messages.sendVote', (p) => p.options.length === 2);
  await until(server, 'View Votes (2) shown', () => {
    const text = pollBubble('Lunch?')?.textContent || '';
    return text.includes('33%') && text.includes('67%') && text.includes('View Votes (2)');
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

  const option = createdRecord.poll.answers.find((answer) => answer.text.text === 'Tacos');
  await user.contextMenu('.poll-message-content button[aria-label="Tacos"]');
  const trigger = await user.see('.chat-contextmenu.active .submenu-trigger', 'Tacos');
  trigger.dispatchEvent(new MouseEvent('mouseenter'));
  await user.click('.chat-contextmenu-submenu.active .btn-menu-item', 'Delete Option');
  expect((await server.request('messages.deletePollAnswer')).params.option).toEqual(option.option);
  await user.gone('.poll-message-content button[aria-label="Tacos"]');

  await user.contextMenu('.poll-message-content', 'Lunch?');
  await user.click('#bubble-contextmenu.active .btn-menu-item', 'Stop Poll');
  await server.request('messages.editMessage');
  await until(server, 'poll closed Final Results', () => pollBubble('Lunch?')?.textContent.includes('Final Results'));
});
