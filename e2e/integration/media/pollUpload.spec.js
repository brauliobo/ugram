import {expect, test} from '../telegram';

test('cancels a poll from its photo upload, then sends a photo poll and votes', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const team = world.addGroup({title: 'Team', creator: alice, members: [bob]});
  world.send(bob.id, team.peer, {text: 'Pick a place'});
  await boot([alice]);
  await page.locator('.chatlist-chat', {hasText: 'Team'}).click();
  const chat = page.locator('.chat.active');
  const jpeg = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    const context = canvas.getContext('2d');
    const pixels = context.createImageData(canvas.width, canvas.height);
    for(let i = 0; i < pixels.data.length; ++i) {
      pixels.data[i] = i % 4 === 3 ? 255 : (i * (i >> 7)) % 256;
    }
    context.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  });
  const create = async(question) => {
    await chat.getByRole('button', {name: 'Attach'}).click();
    await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Poll'}).click();
    await page.getByTestId('create-poll-question').fill(question);
    await page.getByTestId('create-poll-option-0').fill('Park');
    await page.getByTestId('create-poll-option-1').fill('Cafe');
    const photo = page.getByTestId('poll-media-button').first();
    await photo.click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByTestId('poll-media-file').click();
    await (await chooser).setFiles({
      name: 'park.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpeg, 'base64')
    });
    await page.locator('.media-editor__overlay').getByRole('button', {name: 'Done'}).click();
    await expect(photo.locator('img')).toBeVisible();
    await page.getByTestId('create-poll-submit').click();
    await expect(page.getByTestId('create-poll-question')).toHaveCount(0);
    return chat.locator('.bubble.poll-message', {hasText: question});
  };
  const uploads = telegram.hold('upload.saveFilePart');
  const draft = await create('Tomorrow?');
  await expect.poll(() => uploads.requests.length).toBeGreaterThan(1);
  const progress = draft.locator('.preloader-path-new');
  await expect(progress).toBeVisible();
  uploads.requests[0].respond();
  await expect.poll(() => progress.evaluate((circle) => {
    const done = parseFloat(circle.style.strokeDasharray);
    return done > 0 && done < circle.getTotalLength();
  })).toBe(true);
  await draft.locator('.preloader-container').click();
  await page.getByRole('button', {name: 'Cancel Sending', exact: true}).click();
  await expect(draft).toHaveCount(0);
  uploads.release();
  expect(telegram.requestsOf('messages.sendMedia')).toHaveLength(0);
  const poll = await create('Today?');
  await expect(poll).toHaveClass(/is-(sent|read)/);
  const sent = telegram.requestsOf('messages.sendMedia');
  expect(sent).toHaveLength(1);
  expect(sent[0].params.media).toMatchObject({
    _: 'inputMediaPoll',
    poll: {question: {text: 'Today?'}},
    attached_media: {_: 'inputMediaPhoto'}
  });
  await expect(poll.locator('img.media-photo').last()).toBeVisible();
  await poll.getByRole('button', {name: 'Park'}).click();
  await poll.getByRole('button', {name: 'Vote', exact: true}).click();
  await expect(poll).toContainText('100%');
  await expect(poll.locator('img.media-photo').last()).toBeVisible();
  expect(telegram.requestsOf('messages.sendVote').map(({params}) => params.options)).toEqual([
    [sent[0].params.media.poll.answers[0].option]
  ]);
});
