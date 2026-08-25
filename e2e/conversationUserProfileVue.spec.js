import {expect, test} from './fixtures';

async function mountHarness(page) {
    await page.addInitScript(() => {
        addEventListener('unhandledrejection', (event) => {
            if(event.reason?.type === 'AUTH_KEY_UNREGISTERED' || event.reason?.code === 401) {
                event.preventDefault();
            }
        });
    });
    await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
    await page.evaluate(async(modulePath) => {
        const {mountConversationUserProfileE2E} = await import(modulePath);
        mountConversationUserProfileE2E();
    }, '/src/components/chat/conversationUserProfileE2eHarness.js');
}

async function expectPopupWithinViewport(page, minimumMargin) {
    const geometry = await page.locator('.popup-user-profile.active .popup-container').evaluate((container) => {
        const bounds = container.getBoundingClientRect();
        return {
            height: bounds.height,
            left: bounds.left,
            right: innerWidth - bounds.right,
            viewportHeight: innerHeight,
            width: bounds.width
        };
    });

    expect(geometry.left).toBeGreaterThanOrEqual(minimumMargin - 1);
    expect(geometry.right).toBeGreaterThanOrEqual(minimumMargin - 1);
    expect(geometry.height).toBeLessThanOrEqual(geometry.viewportHeight);
    return geometry;
}

test('uses the production sender avatar and profile dialog path on docked desktop', async({page, runtimeErrors}) => {
    await page.setViewportSize({width: 1440, height: 900});
    await mountHarness(page);

    const avatar = page.locator('.bubbles-group-avatar[data-testid="message-sender-avatar"]');
    await expect(avatar).toHaveAttribute('role', 'button');
    await expect(avatar).toHaveAttribute('tabindex', '0');
    await expect(avatar).toHaveAccessibleName('Open profile');
    await avatar.focus();
    await page.keyboard.press('Enter');

    const popup = page.locator('.popup-user-profile.active');
    await expect(popup).toBeVisible();
    await expect(popup).toHaveAttribute('role', 'dialog');
    await expect(popup).toHaveAttribute('aria-modal', 'true');
    await expect(popup.locator('.profile-content')).toBeVisible();
    await expect(popup.getByTestId('user-profile-dialog-header').locator('.session-avatar')).toHaveAttribute('data-peer-id', '424242');
    await expect(popup).toContainText('Selma Santos');
    await expect(popup).toContainText('Deterministic profile rendered through the production profile surface.');
    await expect(popup).toContainText('+1 555 123 4567');
    await expect(popup).toContainText('selma_santos');
    await expect(popup).toContainText('Recife, Brazil');
    await expect(popup).toContainText('Birthday');
    await expect(popup.locator('[data-profile-action="birthday"]')).toBeVisible();
    await expect(popup.getByTestId('user-profile-dialog-stories')).toBeVisible();
    await expect(popup.getByTestId('user-profile-dialog-pinned-gifts')).toBeVisible();
    await expect(popup).toContainText('Profile theme');
    await expect(popup.getByRole('button', {name: 'QR Code'})).toBeVisible();
    await expect(popup.getByTestId('profile-primary-actions')).toContainText('Message');
    await expect(popup.getByTestId('profile-primary-actions')).toContainText('Mute');
    await expect(popup.getByTestId('profile-primary-actions')).toContainText('Call');
    await expect(popup.getByTestId('profile-primary-actions')).toContainText('More');
    await expect(popup).toContainText('DC 4');
    await expect(popup).toContainText('Posts');
    await expect(popup).toContainText('7 items');
    await expect(popup).toContainText('3 groups in common');
    await expect.poll(() => page.evaluate(() => window.__conversationUserProfileE2E.getState())).toMatchObject({
        conversationNavigations: 0
    });

    const geometry = await expectPopupWithinViewport(page, 48);
    expect(geometry.width).toBeGreaterThanOrEqual(527);
    expect(geometry.width).toBeLessThanOrEqual(529);

    const close = popup.locator('.popup-close');
    await expect(close).toHaveAccessibleName('Close');
    await close.click();
    await expect(popup).toHaveCount(0);

    await page.getByTestId('chat-list-row').click();
    await expect(page.locator('.popup-user-profile.active')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__conversationUserProfileE2E.getState())).toMatchObject({
        conversationNavigations: 1
    });

    await page.evaluate(() => window.__conversationUserProfileE2E.destroy());
    expect(runtimeErrors).toEqual([]);
});

test('activates every contact profile action through the dialog controller', async({page, runtimeErrors}) => {
  await page.setViewportSize({width: 1440, height: 900});
  await mountHarness(page);
  const open = async() => {
    await page.evaluate(() => window.__conversationUserProfileE2E.openProfileDirectly('contact'));
    await expect(page.locator('.popup-user-profile.active')).toBeVisible();
  };
  const latestAction = () => page.evaluate(() => window.__conversationUserProfileE2E.getState().actions.at(-1));

  await open();
  let popup = page.locator('.popup-user-profile.active');
  await expect(popup).not.toContainText('Add contact');
  await expect(popup).toContainText('Posts');
  await expect(popup).toContainText('Shared Media');
  await expect(popup).toContainText('3 groups in common');
  await popup.locator('[data-profile-action="birthday"]').click();
  await expect.poll(latestAction).toMatchObject({action: 'birthday'});
  await popup.getByRole('button', {name: 'Open profile photo'}).click();
  await expect.poll(latestAction).toMatchObject({action: 'openAvatar'});
  await popup.getByTestId('user-profile-dialog-link').click();
  await expect.poll(latestAction).toMatchObject({action: 'copy', value: 'https://t.me/selma_santos'});
  await popup.getByTestId('user-profile-dialog-open-saved-music').click();
  await expect.poll(latestAction).toMatchObject({action: 'openSavedMusic'});

  await open();
  popup = page.locator('.popup-user-profile.active');
  await popup.getByTestId('user-profile-dialog-open-stories').click();
  await expect.poll(latestAction).toMatchObject({action: 'openStories'});
  await open();
  popup = page.locator('.popup-user-profile.active');
  await popup.getByTestId('user-profile-dialog-stories').getByRole('button').first().click();
  await expect.poll(latestAction).toMatchObject({action: 'openStory'});
  await open();
  popup = page.locator('.popup-user-profile.active');
  await popup.getByTestId('user-profile-dialog-pinned-gifts').getByRole('button').first().click();
  await expect.poll(latestAction).toMatchObject({action: 'openGift'});

  await popup.getByRole('button', {name: 'QR Code'}).click();
  await expect.poll(latestAction).toMatchObject({action: 'qr'});

  await popup.getByRole('button', {name: 'Mute'}).click();
    await expect.poll(() => page.evaluate(() => window.__conversationUserProfileE2E.getState())).toMatchObject({
        muted: true,
        muteToggles: 1
    });
  await expect(popup.getByRole('button', {name: 'Unmute'})).toBeVisible();

  await popup.getByRole('button', {name: 'More'}).click();
  let menu = page.locator('.btn-menu.active');
  await expect(menu).toBeVisible();
  for(const label of ['Edit', 'Share contact', 'Report']) {
    await expect(menu.locator('.btn-menu-item').filter({hasText: label})).toBeVisible();
  }
  await expect(menu).not.toContainText('Block user');
  await expect(menu).not.toContainText('Add contact');
  await menu.locator('.btn-menu-item').filter({hasText: 'Edit'}).click();
  await expect.poll(latestAction).toMatchObject({action: 'edit'});

  await open();
  popup = page.locator('.popup-user-profile.active');
  await popup.getByRole('button', {name: 'More'}).click();
  menu = page.locator('.btn-menu.active');
  await menu.locator('.btn-menu-item').filter({hasText: 'Share contact'}).click();
  await expect.poll(latestAction).toMatchObject({action: 'share'});

  await open();
  popup = page.locator('.popup-user-profile.active');
  await popup.getByRole('button', {name: 'More'}).click();
  menu = page.locator('.btn-menu.active');
  await menu.locator('.btn-menu-item').filter({hasText: 'Report'}).click();
  await expect.poll(latestAction).toMatchObject({action: 'report'});

  for(const [selector, value] of [
    ['.user-profile-dialog-row[aria-label="Posts"]', 'stories'],
    ['.user-profile-dialog-row[aria-label="Shared Media"]', 'media'],
    ['.user-profile-dialog-row[aria-label^="3 groups"]', 'groups']
  ]) {
    await open();
    await page.locator(`.popup-user-profile.active ${selector}`).click();
    await expect.poll(latestAction).toMatchObject({action: 'openSection', value});
  }

  await open();
  await page.locator('.popup-user-profile.active').getByLabel(/Block user/i).click();
  await expect.poll(latestAction).toMatchObject({action: 'block'});

  await page.evaluate(() => window.__conversationUserProfileE2E.openProfileDirectly('blocked'));
  await page.locator('.popup-user-profile.active').getByLabel(/Unblock/i).click();
  await expect.poll(latestAction).toMatchObject({action: 'unblock'});

  await open();
  await page.locator('.popup-user-profile.active').getByRole('button', {name: 'Call'}).click();
  await expect.poll(latestAction).toMatchObject({action: 'call'});

  await open();
  await page.locator('.popup-user-profile.active').getByRole('button', {name: 'Message'}).click();
  await expect.poll(latestAction).toMatchObject({action: 'message'});

  await page.evaluate(() => window.__conversationUserProfileE2E.destroy());
  await expect(page.locator('[data-vue-mount-owner="conversation-user-profile-dialog"]')).toHaveCount(0);
  expect(await page.evaluate(() => window.__conversationUserProfileE2E)).toBeUndefined();
  expect(runtimeErrors).toEqual([]);
});

test('shows dedicated Add to Contacts for non-contacts and preserves keyboard close', async({page, runtimeErrors}) => {
  await page.setViewportSize({width: 1024, height: 760});
  await mountHarness(page);
  await page.evaluate(() => window.__conversationUserProfileE2E.openProfileDirectly('non-contact'));

  const popup = page.locator('.popup-user-profile.active');
  const addContact = popup.getByLabel(/Add (?:to )?contact/i);
  await expect(addContact).toBeVisible();
  await addContact.focus();
  await expect(addContact).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.__conversationUserProfileE2E.getState().actions.at(-1))).toMatchObject({action: 'addContact'});
  await expect(popup).toHaveCount(0);

  await page.evaluate(() => window.__conversationUserProfileE2E.openProfileDirectly('non-contact'));
  const reopened = page.locator('.popup-user-profile.active');
  await reopened.getByRole('button', {name: 'More'}).click();
  const menu = page.locator('.btn-menu.active');
  await expect(menu).toContainText('Report');
  await expect(menu).not.toContainText('Edit');
  await expect(menu).not.toContainText('Share contact');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(reopened).toHaveCount(0);

  await page.evaluate(() => window.__conversationUserProfileE2E.destroy());
  expect(runtimeErrors).toEqual([]);
});

test('keeps sender-avatar navigation on mobile and floating tablet layouts', async({page, runtimeErrors}) => {
    await page.setViewportSize({width: 420, height: 640});
    await mountHarness(page);
    const avatar = page.getByTestId('message-sender-avatar');

    await avatar.click();
    await expect(page.locator('.popup-user-profile.active')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__conversationUserProfileE2E.getState())).toMatchObject({
        conversationNavigations: 1
    });

    await page.setViewportSize({width: 800, height: 700});
    await page.waitForTimeout(50);
    await avatar.focus();
    await page.keyboard.press('Space');
    await expect(page.locator('.popup-user-profile.active')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__conversationUserProfileE2E.getState())).toMatchObject({
        conversationNavigations: 2
    });

    await page.evaluate(() => window.__conversationUserProfileE2E.openProfileDirectly());
    const popup = page.locator('.popup-user-profile.active');
    await expect(popup.locator('.profile-content')).toBeVisible();
    await expectPopupWithinViewport(page, 48);
    await popup.getByRole('button', {name: 'Close'}).click();

    await page.evaluate(() => window.__conversationUserProfileE2E.destroy());
    expect(runtimeErrors).toEqual([]);
});
