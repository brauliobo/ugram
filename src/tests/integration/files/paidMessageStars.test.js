import {chatWithBob, openChat} from '../chat';

it('prompts for Stars confirmation when messaging a user who charges stars', async() => {
  const {user} = await chatWithBob((_world, _alice, bob) => {
    bob.starsPerMessage = 5;
  });

  await openChat(user, 'Bob');
  await user.type('.input-message-input[data-peer-id]', 'Hi');
  await user.click('.btn-send');
  await user.see('.popup-confirmation', '5 Stars');
});
