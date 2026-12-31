import EventListenerBase from '@helpers/eventListenerBase';

/**
 * UI-only event names. These events never cross the backend/worker boundary.
 */
export const UI_EVENTS = Object.freeze({
  BACKGROUND_CHANGE: 'ui:background_change',
  CHAT_BACKGROUND_SET: 'ui:chat_background_set',
  LANGUAGE_APPLY: 'ui:language_apply',
  LANGUAGE_CHANGE: 'ui:language_change',
  RIGHT_SIDEBAR_TOGGLE: 'ui:right_sidebar_toggle',
  THEME_CHANGE: 'ui:theme_change',
  THEME_CHANGED: 'ui:theme_changed',
  UGRAM_DELETIONS_CLEARED: 'ui:ugram_deletions_cleared'
});

export const UI_EVENT_NAMES = Object.freeze(Object.values(UI_EVENTS));

export function createUiEventsBus() {
  const bus = new EventListenerBase();
  return {
    addEventListener(name, listener, options) {
      bus.addEventListener(name, listener, options);
    },
    removeEventListener(name, listener, options) {
      bus.removeEventListener(name, listener, options);
    },
    on(name, listener, options) {
      bus.addEventListener(name, listener, options);
      let active = true;
      return () => {
        if(!active) {
          return;
        }
        active = false;
        bus.removeEventListener(name, listener, options);
      };
    },
    once(name, listener) {
      return this.on(name, listener, {once: true});
    },
    emit(name, ...args) {
      bus.dispatchEvent(name, ...args);
    },
    dispatchEvent(name, ...args) {
      bus.dispatchEvent(name, ...args);
    }
  };
}

export const uiEvents = createUiEventsBus();
export default uiEvents;
