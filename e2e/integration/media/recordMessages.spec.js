import {ALL_FORMATS, BufferSource, Input} from 'mediabunny';
import {expect, test} from '../telegram';

test.use({
  launchOptions: {args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']}
});

test('M11: record, trim, preview and send voice and round video messages', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Send a recording'});
  await boot([alice]);
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  const chat = page.locator('.chat.active');
  const send = chat.getByTestId('chat-composer-send');
  const panel = chat.locator('.voice-recording-panel');

  for(const kind of ['voice', 'video']) {
    if(kind === 'video') {
      await send.click({button: 'right'});
      await page.locator('.btn-menu.active .btn-menu-item', {hasText: /Video Message/i}).click();
    }
    await send.click();
    await expect(panel).toBeVisible();
    if(kind === 'video') await expect(page.locator('.video-recording-preview')).toBeVisible();
    await expect(panel.locator('.voice-recording-timer')).toHaveText(/0:0[2-9]/);
    await panel.locator('.voice-recording-pause-toggle').click();
    await expect(panel).toHaveClass(/panel--paused/);
    const start = panel.getByRole('slider', {name: 'Trim voice start'});
    for(let i = 0; i < 10; i++) await start.press('Shift+ArrowRight');
    await expect(start).toHaveAttribute('aria-valuenow', '50');
    const trimmedTime = await panel.locator('.voice-recording-timer').innerText();
    await panel.locator('.voice-recording-play').click();
    await expect(panel, kind).toHaveClass(/panel--playing/);
    await send.click();
    await expect(panel).toBeHidden();
    const voice = kind === 'voice';
    const bubble = chat.locator('.bubble.is-out').last();
    await expect(bubble.locator(voice ? 'audio-element.is-voice' : '.video-round-canvas')).toBeVisible();
    await expect.poll(() => telegram.requestsOf('messages.sendMedia').length).toBe(voice ? 1 : 2);
    const {attributes, file} = telegram.requestsOf('messages.sendMedia').at(-1).params.media;
    const recording = attributes.find((attr) => attr.pFlags?.[voice ? 'voice' : 'round_message']);
    expect(recording.duration).toBe(Number(trimmedTime.split(':').at(-1)));
    const parts = telegram.requestsOf('upload.saveFilePart')
      .map(({params}) => params)
      .filter(({file_id}) => file_id === file.id)
      .sort((a, b) => a.file_part - b.file_part);
    const bytes = Buffer.concat(parts.map(({bytes}) => bytes));
    const input = new Input({source: new BufferSource(bytes), formats: ALL_FORMATS});
    const duration = await input.computeDuration();
    input.dispose();
    expect(Math.abs(duration - recording.duration), kind).toBeLessThan(0.6);
    if(voice) expect(recording.waveform.length).toBeGreaterThan(0);
  }
});
