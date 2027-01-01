import {expect, test} from '../telegram';

const appUrl = 'https://mini.example.com/app';
const otherUrl = 'https://other.example.com/page';

const miniApp = `
  <button id="popup">Choose</button>
  <button id="write">Allow messages</button>
  <button id="phone">Share number</button>
  <button id="location">Share location</button>
  <button id="clipboard">Paste</button>
  <button id="invoice">Checkout</button>
  <a href="${otherUrl}">Leave app</a>
  <output></output>
  <script>
    const send = (eventType, eventData) => parent.postMessage(JSON.stringify({eventType, eventData}), '*');
    window.addEventListener('message', (event) => {
      const {eventType, eventData} = JSON.parse(event.data);
      const line = document.createElement('div');
      line.textContent = eventType + ' ' + JSON.stringify(eventData);
      document.querySelector('output').append(line);
    });
    document.querySelector('#popup').onclick = () => send('web_app_open_popup', {
      title: 'Delivery', message: 'Choose delivery', buttons: [
        {id: 'express', text: 'Express'}, {id: 'pickup', text: 'Pickup'}, {id: 'cancel', type: 'cancel'},
        {id: 'extra', text: 'Extra'}
      ]
    });
    document.querySelector('#write').onclick = () => send('web_app_request_write_access');
    document.querySelector('#phone').onclick = () => send('web_app_request_phone');
    document.querySelector('#location').onclick = () => send('web_app_request_location');
    document.querySelector('#clipboard').onclick = () => send('web_app_read_text_from_clipboard', {req_id: 'paste'});
    document.querySelector('#invoice').onclick = () => send('web_app_open_invoice', {slug: 'expired'});
    send('web_app_ready');
    send('web_app_setup_main_button', {is_visible: true, is_active: true, text: 'Order'});
    send('web_app_setup_secondary_button', {is_visible: true, is_active: true, text: 'Details'});
  </script>
`;

test('opens a menu Mini App, exchanges button and permission results and keeps the bridge on its origin', async({page, telegram, boot}) => {
  page.setDefaultTimeout(15000);
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bot = world.addUser({
    firstName: 'ShopBot', username: 'shop_bot', bot: true,
    botMenuButton: {text: 'Open App', url: appUrl, sameOrigin: true}
  });
  world.send(bot.id, {_: 'peerUser', user_id: alice.id}, {text: 'Welcome'});
  await page.route(appUrl + '**', (route) => route.fulfill({contentType: 'text/html', body: miniApp}));
  await page.route(otherUrl, (route) => route.fulfill({
    contentType: 'text/html',
    body: `<output></output><script>
      window.addEventListener('message', (event) => {
        document.querySelector('output').append(JSON.parse(event.data).eventType);
      });
      parent.postMessage(JSON.stringify({eventType: 'web_app_setup_main_button', eventData: {text: 'Changed'}}), '*');
      parent.postMessage(JSON.stringify({eventType: 'page_loaded'}), '*');
    </script>`
  }));
  await boot([alice]);
  await page.locator('.chatlist-chat').filter({hasText: 'ShopBot'}).click();
  await page.locator('.new-message-bot-commands').filter({hasText: 'Open App'}).click();
  await page.getByRole('button', {name: 'Launch'}).click();
  const frame = page.frameLocator('[data-testid="in-app-browser"] iframe');
  const output = frame.locator('output');
  const main = page.locator('.web-app-button:not(.web-app-button-secondary)');
  await expect(main).toHaveText('Order');
  expect(telegram.requestsOf('messages.requestWebView')[0].params.bot.user_id).toBe(bot.id);
  await main.click();
  await expect(output).toContainText('main_button_pressed');
  await page.locator('.web-app-button-secondary').click();
  await expect(output).toContainText('secondary_button_pressed');

  await frame.getByText('Choose').click();
  const popup = page.locator('.popup-confirmation');
  await expect(popup).toContainText('Choose delivery');
  await expect(popup.locator('.popup-button')).toHaveCount(3);
  await popup.getByText('Pickup').click();
  await expect(output).toContainText('popup_closed {"button_id":"pickup"}');

  await frame.getByText('Allow messages').click();
  await expect(page.getByTestId('web-app-write_access-permission')).toBeVisible();
  await page.getByTestId('web-app-write_access-permission').getByText('OK', {exact: true}).click();
  await expect(output).toContainText('write_access_requested {"status":"allowed"}');
  expect(telegram.requestsOf('bots.allowSendMessage')[0].params.bot.user_id).toBe(bot.id);
  await frame.getByText('Share number').click();
  await expect(page.getByTestId('web-app-phone-permission')).toBeVisible();
  await page.getByTestId('web-app-phone-permission').getByText('Cancel', {exact: true}).click();
  await expect(output).toContainText('phone_requested {"status":"cancelled"}');
  expect(telegram.requestsOf('messages.sendMedia')).toHaveLength(0);

  await frame.getByText('Share location').click();
  await page.getByTestId('web-app-permission-decline').click();
  await expect(output).toContainText('location_requested {"available":false}');
  await frame.getByText('Paste').click();
  await expect(output).toContainText('clipboard_text_received {"req_id":"paste"}');

  await frame.getByText('Checkout').click();
  await expect(output).toContainText('invoice_closed {"slug":"expired","status":"failed"}');
  expect(telegram.requestsOf('payments.getPaymentForm')[0].params.invoice.slug).toBe('expired');

  const loaded = page.evaluate(() => new Promise((resolve) => {
    function onMessage(event) {
      if(event.origin !== 'https://other.example.com' || JSON.parse(event.data).eventType !== 'page_loaded') return;
      window.removeEventListener('message', onMessage);
      resolve();
    }
    window.addEventListener('message', onMessage);
  }));
  await frame.getByText('Leave app').click();
  await loaded;
  expect(await main.textContent()).toBe('Order');
  await main.click();
  await page.locator('[data-testid="in-app-browser"] iframe').evaluate((iframe, url) => {
    iframe.contentWindow.postMessage(JSON.stringify({eventType: 'finished'}), url);
  }, otherUrl);
  await expect(output).toHaveText('finished');
});
