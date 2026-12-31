import {createTelegramProvider} from '../backends/telegram/index';
import {hasActiveProvider, registerProvider} from './registry';

let defaultRegistered = false;

export function registerDefaultBackend() {
  if(hasActiveProvider()) {
    defaultRegistered = true;
    return;
  }
  defaultRegistered = true;
  registerProvider(createTelegramProvider(), {activate: true});
}

export function ensureDefaultProvider() {
  if(!defaultRegistered || !hasActiveProvider()) {
    registerDefaultBackend();
  }
}
