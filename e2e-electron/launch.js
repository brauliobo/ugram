import {_electron as electronLauncher} from '@playwright/test';
import {getElectronLaunchArgs} from '../electron/displayBackend.js';

export function launchElectron(options = {}) {
  return electronLauncher.launch({
    ...options,
    args: getElectronLaunchArgs(options.args, {env: options.env || process.env})
  });
}
