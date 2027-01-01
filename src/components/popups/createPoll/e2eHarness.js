import backend from '@backend';
import {openCreatePollPopup} from './index';

export function mountCreatePollE2E() {
  const calls = [];
  const launcher = document.createElement('button');
  launcher.dataset.testid = 'create-poll-launcher';
  launcher.textContent = 'Open poll';
  document.body.append(launcher);
  Object.assign(backend.session, {
    getLimits: async() => ({
      captionLength: 1024,
      pollAnswers: 12,
      pollClosePeriod: 2628000,
      pollCountries: 12
    })
  });
  Object.assign(backend.messages, {
    getWebPagePreview: async(url) => ({
      _: 'messageMediaWebPage',
      pFlags: {},
      webpage: {_: 'webPageEmpty', id: 0, url}
    })
  });
  let activePopup;
  const state = {
    calls,
    launcher,
    show(options = {}) {
      activePopup = openCreatePollPopup({
        animateApp: false,
        navigation: false,
        onSubmit: (payload) => calls.push(payload),
        selectMedia: async() => ({
          type: 'photo',
          objectUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==',
          blob: new Blob(['photo'], {type: 'image/png'}),
          width: 1,
          height: 1
        }),
        supportedMediaTypes: ['photo', 'link', 'sticker'],
        testId: 'fixture-create-poll',
        ...options
      });
      return activePopup;
    },
    getModel() {
      return activePopup?.getSnapshot().layoutProps.pollController.model;
    },
    destroy() {
      activePopup?.forceHide();
      launcher.remove();
      delete window.__createPollE2E;
    }
  };
  window.__createPollE2E = state;
  return state;
}
