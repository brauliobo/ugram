import {installElectronAutomation} from '../../fakes/electronAutomation';
import {onClosePage} from '../browser';
import {chatWithBob, peerUser} from '../chat';

it('sends a formatted alert and forwards incoming messages from the selected chat', async() => {
  onClosePage(installElectronAutomation());
  let carol;
  const {server, user, alice, bob} = await chatWithBob((world, alice) => {
    carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
    world.send(carol.id, peerUser(alice), {text: 'Ready'});
  });
  const pick = async(id, name) => {
    const picker = `[data-testid="${id}"]`;
    await user.click(`${picker} .ugram-peer-picker__trigger`);
    await user.click(`${picker} .ugram-peer-option`, name);
  };
  const choose = async(selector, value) => {
    const select = await user.see(selector);
    select.value = value;
    select.dispatchEvent(new Event('change', {bubbles: true}));
  };
  await user.see('.chatlist-chat', 'Bob');
  await user.click('#ugram-bridge-toggle-btn');
  await user.click('[data-quick-trigger="telegram.incoming"]');
  await user.click('[data-quick-action="telegram.send"]');
  await user.click('[data-automation-action="advanced-editor"]');
  await user.type('[data-rule-field="name"]', 'Relay updates');
  await choose('[data-rule-field="mediaFilter"]', 'any');
  await pick('trigger-source-peer', 'Bob');
  await pick('action-send-peer-0', 'Carol');
  await user.type('[data-action-field="template"]', 'From {{author}}: {{text}}');
  await user.click('[data-rule-action="add-step"]');
  await choose('[data-action-step-idx="1"] [data-action-field="type"]', 'telegram.forward');
  await pick('action-forward-peers-1', 'Saved Messages');
  await user.click('[data-rule-action="save"]');
  await user.see('.ugram-auto-rule-card', 'Relay updates');
  await server.device(carol).send(alice, 'Unrelated');
  await user.see('.chatlist-chat', 'Unrelated');
  await server.device(bob).send(alice, 'New plans');
  const [message] = server.world.history(alice.id, peerUser(bob));
  const sent = await server.request('messages.sendMessage');
  expect(sent.params).toMatchObject({peer: {user_id: carol.id}, message: 'From Bob: New plans'});
  const forwarded = await server.request('messages.forwardMessages');
  expect(forwarded.params).toMatchObject({from_peer: {user_id: bob.id}, to_peer: {user_id: alice.id}, id: [message.id]});
  await user.see('[data-run-id]', 'Succeeded');
  await user.see('.chatlist-chat', 'From Bob: New plans');
  expect(server.requestsOf('messages.sendMessage')).toHaveLength(1);
  expect(server.requestsOf('messages.forwardMessages')).toHaveLength(1);
});
