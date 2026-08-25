import {expect, test} from '@playwright/test';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {launchElectron} from './launch.js';

const APP_URL = 'http://127.0.0.1:8102/?test=1&authCard=signUp&noWorker=1&noServiceWorker=1&noMultipleTransports=1';
const BOOTSTRAP_URL = 'http://127.0.0.1:8102/e2e-electron/windowControls.html';

function getElectronEnvironment() {
  const environment = {
    ...process.env,
    ELECTRON_DEV_SERVER_URL: BOOTSTRAP_URL,
    UGRAM_ELECTRON_DEV_CONTROL: '0'
  };
  delete environment.ELECTRON_RUN_AS_NODE;
  return environment;
}

test('cold-starts pure Vapor auth and hands a successful sign-in to chat without mutating credentials', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-auth-vapor-'));
  const electronApp = await launchElectron({
    args: ['.', `--user-data-dir=${userDataDirectory}`],
    env: getElectronEnvironment()
  });
  const runtimeErrors = [];

  try {
    const page = await electronApp.firstWindow();
    await page.addInitScript(() => {
      window.__authVaporElectron = {
        dialogStarts: 0,
        persistedStates: 0,
        signUps: 0
      };

      const install = async() => {
        const managers = window.rootScope?.managers;
        if(!managers) {
          window.setTimeout(install, 0);
          return;
        }

        managers.appStateManager = {pushToState: async() => undefined};
        managers.appProfileManager = {uploadProfilePhoto: async() => undefined};
        managers.appAccountManager = {
          getPasskeyLoginOptions: async() => {
            throw new Error('passkeys disabled for auth Electron e2e');
          },
          signUp: async() => {
            ++window.__authVaporElectron.signUps;
            return {_: 'auth.authorization'};
          }
        };

        const {setBootstrapImTestServices} = await import('/src/pages/bootstrapIm.js');
        setBootstrapImTestServices({
          persistSignedInState: async() => ++window.__authVaporElectron.persistedStates,
          loadDialogsManager: async() => ({
            default: {
              start() {
                ++window.__authVaporElectron.dialogStarts;
                document.body.classList.add('is-left-column-shown');
              }
            }
          }),
          loadFonts: async() => undefined,
          loadRecorder: async() => null,
          loadVideoFrameCallback: async() => undefined,
          scheduleAuthDisposal: (callback) => window.setTimeout(callback, 0)
        });
        window.__authVaporElectron.ready = true;
      };

      void install();
    });

    page.on('console', (message) => {
      if(message.type() === 'error') runtimeErrors.push(message.text());
    });
    page.on('pageerror', (error) => runtimeErrors.push(error.stack || error.message));
    await page.goto(APP_URL, {waitUntil: 'domcontentloaded'});
    await page.waitForFunction(() => window.__authVaporElectron?.ready === true);

    await expect(page.getByTestId('auth-sign-up-card')).toBeVisible();
    await page.getByTestId('auth-sign-up-first-name').fill('Vapor');
    await page.getByTestId('auth-sign-up-last-name').fill('Tester');
    await page.getByTestId('auth-sign-up-submit').click();

    await expect(page.locator('#page-chats')).toBeVisible();
    await expect(page.locator('#auth-flow-root')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => ({...window.__authVaporElectron}))).toMatchObject({
      dialogStarts: 1,
      persistedStates: 1,
      signUps: 1
    });
    expect(runtimeErrors).toEqual([]);
  } finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
