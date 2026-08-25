import {expect, test} from '@playwright/test';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {launchElectron} from './launch.js';

const APP_URL = 'http://127.0.0.1:8102/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

function getElectronEnvironment() {
    const environment = {
        ...process.env,
        ELECTRON_DEV_SERVER_URL: APP_URL,
        UGRAM_ELECTRON_DEV_CONTROL: '0'
    };
    delete environment.ELECTRON_RUN_AS_NODE;
    return environment;
}

test('renders rich text and cleans hot-reload guard scopes in Electron', async() => {
    const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-rich-text-'));
  const electronApp = await launchElectron({
        args: ['.', `--user-data-dir=${userDataDirectory}`],
        env: getElectronEnvironment()
    });
    const runtimeErrors = [];
    try {
        const page = await electronApp.firstWindow();
        page.on('console', (message) => {
            if(message.type() === 'error')
                runtimeErrors.push(message.text());
        });
        page.on('pageerror', (error) => runtimeErrors.push(error.stack || error.message));
        await page.waitForLoadState('domcontentloaded');
        await page.evaluate(async(modulePath) => {
            const {mountRichTextHotReloadE2E} = await import(modulePath);
            mountRichTextHotReloadE2E();
        }, '/src/lib/solidjs/richTextHotReloadE2eHarness.js');

        await expect(page.getByTestId('rich-text-hot-reload-e2e')).toBeVisible();
        await expect.poll(() => page.evaluate(() => window.__richTextHotReloadE2E.getState().guard.cleaned)).toBe(true);
        await page.evaluate(() => window.__richTextHotReloadE2E.render('Electron ✅'));
        await expect.poll(() => page.evaluate(() => window.__richTextHotReloadE2E.getState().text)).toBe('Electron ');
        await expect.poll(() => page.evaluate(() => window.__richTextHotReloadE2E.getState().adapterEmojiCount)).toBe(1);
        await page.evaluate(() => window.__richTextHotReloadE2E.destroy());
        await expect(page.locator('.rich-text-hot-reload-e2e-host')).toHaveCount(0);
        expect(runtimeErrors).toEqual([]);
    }
    finally {
        await electronApp.close();
        await rm(userDataDirectory, {recursive: true, force: true});
    }
});
