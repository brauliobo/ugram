import {EventEmitter} from 'node:events';
import {createRequire} from 'node:module';
import {installElectronHostFake} from './electronHost';

const require = createRequire(import.meta.url);
const {createAutomationEngine} = require('../../../electron/automationEngine.js');
const {AUTOMATION_CHANNELS: channels} = require('../../../electron/multimodalConstants.js');

export function installElectronAutomation() {
  installElectronHostFake();
  const renderer = new EventEmitter();
  const ipcMain = new EventEmitter();
  const handlers = new Map();
  ipcMain.handle = (name, handler) => handlers.set(name, handler);
  ipcMain.removeHandler = (name) => handlers.delete(name);
  const webContents = {
    send: (name, data) => renderer.emit(name, structuredClone(data))
  };
  const engine = createAutomationEngine({ipcMain, mainWindow: {webContents}});
  const event = {sender: webContents};
  const invoke = (name) => async(data) => structuredClone(await handlers.get(name)(event, structuredClone(data)));
  const subscribe = (name) => (fn) => {
    renderer.on(name, fn);
    return () => renderer.off(name, fn);
  };
  const send = (name) => (data) => ipcMain.emit(name, event, structuredClone(data));
  window.electronHelpers.automation = {
    getState:               invoke(channels.getState),
    saveRule:               invoke(channels.saveRule),
    setMasterEnabled:       invoke(channels.setMasterEnabled),
    listTelegramPeers:      invoke(channels.listTelegramPeers),
    reportTelegramIncoming: send(channels.telegramIncoming),
    sendTelegramResponse:   send(channels.telegramResponse),
    onTelegramRequest:      subscribe(channels.telegramRequest),
    onStateChange:          subscribe(channels.stateChanged)
  };
  return engine.destroy;
}
