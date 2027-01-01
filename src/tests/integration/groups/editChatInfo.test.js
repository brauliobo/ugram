import {aliceWithContacts, nextFileInput, openDialog, openEditModal} from './setup';
import {makeJpeg} from '../../telegramApi/world/mediaBytes';

it('edits chat title, about, photo, and broadcast signatures only when changed', async() => {
  const {server, user, news, club} =
    await aliceWithContacts((world, {alice, bob}) => {
      const news = world.addChannel({title: 'Daily news', creator: alice});
      const club = world.addGroup({title: 'Book club', creator: alice, members: [bob]});
      return {news, club};
    });

  // 1. Broadcast channel: clicking Save unchanged sends nothing; empty title disables Save
  await openDialog(user, 'Daily news');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-save"]');
  await user.gone('[data-testid="edit-peer-modal"]');
  expect(server.requestsOf('channels.editTitle')).toHaveLength(0);
  expect(server.requestsOf('messages.editChatAbout')).toHaveLength(0);

  await openEditModal(user);
  await user.type('[data-testid="edit-peer-title"]', '');
  await user.see('[data-testid="edit-peer-save"][disabled]');
  await user.type('[data-testid="edit-peer-title"]', 'Evening news');
  await user.type('[data-testid="edit-peer-about"]', 'Nightly headlines');

  nextFileInput(new File([makeJpeg()], 'avatar.jpg', {type: 'image/jpeg'}));
  await user.click('[data-testid="edit-peer-avatar-btn"]');
  await user.see('.popup-avatar');
  await user.click('.popup-avatar .btn-crop');
  await user.gone('.popup-avatar');

  await user.see('[data-testid="edit-peer-save"]:not([disabled])');
  await user.click('[data-testid="edit-peer-save"]');
  await user.gone('[data-testid="edit-peer-modal"]');

  await user.see('.chat.active .chat-info .peer-title', 'Evening news');
  const editTitleReq = await server.request('channels.editTitle', (params) => params.channel.channel_id === news.id);
  expect(editTitleReq.params.title).toBe('Evening news');
  const editAboutReq = await server.request('messages.editChatAbout', (params) => params.peer.channel_id === news.id);
  expect(editAboutReq.params.about).toBe('Nightly headlines');
  await server.request('upload.saveFilePart');
  const uploadPhotoReq = await server.request(
    'channels.editPhoto',
    (params) => params.channel.channel_id === news.id && params.photo._ === 'inputChatUploadedPhoto'
  );
  expect(uploadPhotoReq.params.photo.file).toBeTruthy();

  // Toggle signatures & remove photo
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-signatures"]');
  const sigReq = await server.request('channels.toggleSignatures', (params) => params.channel.channel_id === news.id);
  expect(sigReq.params.pFlags.signatures_enabled).toBe(true);
  await user.click('[data-testid="edit-peer-signature-profiles"]');
  const sigProfReq = await server.request(
    'channels.toggleSignatures',
    (params) => params.channel.channel_id === news.id && params.pFlags?.profiles_enabled
  );
  expect(sigProfReq.params.pFlags.profiles_enabled).toBe(true);

  await user.click('[data-testid="edit-peer-remove-photo"]');
  await user.click('[data-testid="edit-peer-save"]');
  await user.gone('[data-testid="edit-peer-modal"]');
  await server.request(
    'channels.editPhoto',
    (params) => params.channel.channel_id === news.id && params.photo._ === 'inputChatPhotoEmpty'
  );

  // 2. Basic group: messages.editChatTitle & messages.editChatAbout
  await openDialog(user, 'Book club');
  await openEditModal(user);
  await user.type('[data-testid="edit-peer-title"]', 'Reading club');
  await user.type('[data-testid="edit-peer-about"]', 'Weekly books');
  await user.click('[data-testid="edit-peer-save"]');
  await user.gone('[data-testid="edit-peer-modal"]');

  await user.see('.chat.active .chat-info .peer-title', 'Reading club');
  const groupTitleReq = await server.request('messages.editChatTitle', (params) => params.chat_id === club.id);
  expect(groupTitleReq.params.title).toBe('Reading club');
  const groupAboutReq = await server.request('messages.editChatAbout', (params) => params.peer.chat_id === club.id);
  expect(groupAboutReq.params.about).toBe('Weekly books');
});
