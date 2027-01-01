import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {all, until} from '../user';
import {TelegramServer} from '../../telegramApi/server';

function toggleCheckbox(labelText) {
  const input = document.querySelector(`input[aria-label="${labelText}"]`);
  if(!input) throw new Error(`Missing checkbox ${labelText}`);
  input.checked = !input.checked;
  input.dispatchEvent(new Event('change', {bubbles: true}));
}

it('M17a: creates a checklist, ticks and appends tasks, edits items, and enforces forwarded/personal restrictions', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  alice.premium = true;

  const team = server.world.addGroup({title: 'Team', creator: alice, members: [bob]});
  server.world.send(bob.id, team.peer, {text: 'Ready for checklists'});

  server.world.send(bob.id, team.peer, {
    media: {
      _: 'messageMediaToDo',
      pFlags: {},
      todo: {
        _: 'todoList',
        pFlags: {},
        title: {_: 'textWithEntities', text: 'Bob Only', entities: []},
        list: [{_: 'todoItem', id: 1, title: {_: 'textWithEntities', text: 'Private step', entities: []}}]
      },
      completions: []
    }
  });

  server.world.send(bob.id, team.peer, {
    fwdFrom: {_: 'messageFwdHeader', pFlags: {}, date: server.world.now, from_id: peerUser(bob)},
    media: {
      _: 'messageMediaToDo',
      pFlags: {},
      todo: {
        _: 'todoList',
        pFlags: {others_can_complete: true},
        title: {_: 'textWithEntities', text: 'Forwarded List', entities: []},
        list: [{_: 'todoItem', id: 1, title: {_: 'textWithEntities', text: 'Copied step', entities: []}}]
      },
      completions: []
    }
  });

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'Team');

  // 1. Create a Group Checklist via Attach -> Checklist.
  await user.click('.attach-file');
  await user.click('.btn-menu.active .btn-menu-item', 'Checklist');
  await user.see('[data-testid="checklist-title"]');
  await user.type('[data-testid="checklist-title"]', 'Release');
  await user.click('[data-testid="checklist-popup-content"] button', 'Add task');
  await user.type('[data-testid="checklist-task-0"]', 'Build');
  await user.click('[data-testid="checklist-popup-content"] button', 'Add task');
  await user.type('[data-testid="checklist-task-1"]', 'Test');
  toggleCheckbox('Allow others to mark tasks as done');
  toggleCheckbox('Allow others to add tasks');
  await user.click('[data-testid="checklist-popup-content"] button', 'Create');
  await user.gone('[data-testid="checklist-title"]');

  const sendReq = await server.request('messages.sendMedia', (p) => p.media?._ === 'inputMediaTodo');
  expect(sendReq.params.media.todo.title.text).toBe('Release');

  const checklistBubble = (title) => all('.bubble').find((el) => el.textContent.includes(title));
  await until(server, 'Release checklist rendered', () => checklistBubble('Release'));
  expect(checklistBubble('Release').textContent).toContain('Group Checklist');
  expect(checklistBubble('Release').textContent).toContain('0 of 2 tasks completed');

  // 2. Tick a task -> Alice sees completion and her name, then uncheck it back to 0 of 2.
  const buildBtn = checklistBubble('Release').querySelector('[data-checklist-item-id="1"]');
  buildBtn.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, cancelable: true, key: 'Enter', code: 'Enter'}));
  await server.request('messages.toggleTodoCompleted', (p) => p.completed?.includes(1));
  await until(server, 'Task 1 completed by Alice', () => {
    const bubble = checklistBubble('Release');
    return bubble?.querySelector('[data-checklist-item-id="1"]')?.getAttribute('aria-pressed') === 'true' &&
      bubble.textContent.includes('1 of 2 tasks completed') &&
      bubble.textContent.includes('Alice');
  });

  checklistBubble('Release').querySelector('[data-checklist-item-id="1"]').click();
  await server.request('messages.toggleTodoCompleted', (p) => p.incompleted?.includes(1));
  await until(server, 'Task 1 uncompleted back to 0 of 2', () => {
    const bubble = checklistBubble('Release');
    return bubble?.querySelector('[data-checklist-item-id="1"]')?.getAttribute('aria-pressed') === 'false' &&
      bubble.textContent.includes('0 of 2 tasks completed');
  });

  checklistBubble('Release').querySelector('[data-checklist-item-id="1"]').click();
  await server.request('messages.toggleTodoCompleted', (p) => p.completed?.includes(1));
  await until(server, 'Task 1 re-completed before Bob finishes 2 of 2', () => {
    return checklistBubble('Release')?.querySelector('[data-checklist-item-id="1"]')?.getAttribute('aria-pressed') === 'true';
  });

  // 3. Bob ticks task 2 from another device -> Alice sees 2 of 2 and Bob.
  const aliceCopy = server.world.account(alice.id).messages.find((m) => m.media?._ === 'messageMediaToDo' && m.media.todo.title.text === 'Release');
  const nextMedia = structuredClone(aliceCopy.media);
  nextMedia.completions.push({_: 'todoCompletion', id: 2, completed_by: peerUser(bob), date: ++server.world.now});
  server.world.edit(bob.id, team.peer, aliceCopy.id, {text: aliceCopy.message, entities: aliceCopy.entities, media: nextMedia});
  await until(server, 'Task 2 completed by Bob', () => {
    const bubble = checklistBubble('Release');
    return bubble?.textContent.includes('2 of 2 tasks completed') && bubble.textContent.includes('Bob');
  });

  // 4. Append a task via context menu -> Add Tasks.
  await user.contextMenu('[data-testid="checklist-bubble"]', 'Release');
  await user.click('#bubble-contextmenu.active .btn-menu-item', 'Add Tasks');
  await user.see('[data-testid="checklist-popup-content"]');
  await user.click('[data-testid="checklist-popup-content"] button', 'Add task');
  await user.type('[data-testid="checklist-task-2"]', 'Ship');
  await user.click('[data-testid="checklist-popup-content"] button', 'Save');
  await user.gone('[data-testid="checklist-popup-content"]');
  await server.request('messages.appendTodoList');
  await until(server, 'Appended Ship task rendered', () => {
    const text = checklistBubble('Release')?.textContent || '';
    return text.includes('Ship') && text.includes('2 of 3 tasks completed');
  });

  // 5. Edit checklist title via context menu -> Edit.
  await user.contextMenu('[data-testid="checklist-bubble"]', 'Release');
  await user.click('#bubble-contextmenu.active .btn-menu-item', 'Edit');
  await user.see('[data-testid="checklist-title"]');
  await user.type('[data-testid="checklist-title"]', 'Release v2');
  await user.click('[data-testid="checklist-popup-content"] button', 'Save');
  await user.gone('[data-testid="checklist-popup-content"]');
  await server.request('messages.editMessage');
  await until(server, 'Edited checklist title rendered', () => checklistBubble('Release v2'));

  // 6. Forwarded checklist and personal checklist show readonly toast restrictions.
  const toggleCountBefore = server.requestsOf('messages.toggleTodoCompleted').length;
  checklistBubble('Forwarded List').querySelector('[data-checklist-item-id="1"]').click();
  await user.see('.toast.is-visible', "You can't edit forwarded checklists.");
  document.body.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}));
  await user.gone('.toast.is-visible');

  checklistBubble('Bob Only').querySelector('[data-checklist-item-id="1"]').click();
  await user.see('.toast.is-visible', 'Bob has restricted others from marking tasks as done.');
  expect(server.requestsOf('messages.toggleTodoCompleted')).toHaveLength(toggleCountBefore);
});
