import {chatWithBob, openChat} from '../chat';

it('runs worker intervals and service-worker checks through host.workers', async() => {
  const {user, host, app: {serializeLogs}} = await chatWithBob();

  await openChat(user, 'Bob');

  expect(host.workers.peekIsServiceWorkerOnline()).toBe(false);
  expect(host.workers.peekHasServiceWorkerDownloads()).toBe(false);

  const ticks = [];
  const intervalId = await new Promise((resolve) => {
    let idPromise;
    const cb = () => {
      ticks.push(1);
      if(ticks.length === 1) {
        void idPromise.then((id) => {
          void host.workers.clearInterval(id).then(() => resolve(id));
        });
      }
    };
    idPromise = host.workers.setInterval(cb, 5);
  });

  expect(typeof intervalId).toBe('number');
  expect(ticks).toEqual([1]);
  host.workers.setUninterruptibleActivity({activity: 'PlayingMedia', active: true});
  host.workers.setUninterruptibleActivity({activity: 'PlayingMedia', active: false});

  const ndjson = await serializeLogs();
  const meta = JSON.parse(ndjson.split('\n')[0]);
  expect(meta).toMatchObject({__meta: true});
});
