import {CreateBotController} from '@components/popups/createBot/createBotController';
import createLimitLine from '@components/limitLine';

export function mountCreateBotPopupE2E() {
  const controller = new CreateBotController({
    managers: {
      appBotsManager: {
        checkUsername: async() => 'available'
      }
    },
    suggestedBotName: 'Example bot',
    suggestedUsername: 'example_bot',
    onCreate: async() => true
  });
  controller.show();
  return controller;
}

export function mountLimitLineE2E() {
  const host = document.createElement('div');
  host.dataset.testid = 'limit-line-harness';
  const hint = document.createElement('span');
  hint.textContent = '50';
  const line = createLimitLine({
    class: 'limit-line-e2e',
    hint,
    hintIcon: 'star',
    progress: 0.5,
    onScrub: (value) => host.dataset.progress = String(value)
  });
  host.append(line.element);
  document.body.append(host);
  return {host, line};
}
