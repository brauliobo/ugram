import {afterEach, describe, expect, it, vi} from 'vitest';
import TopbarPlate, {createTopbarPlate} from './topbarPlate';

vi.mock('@components/buttonIcon', () => ({
  default: (className) => {
    const button = document.createElement('button');
    button.className = className;
    return button;
  }
}));

vi.mock('@components/ripple', () => ({default: () => ({dispose() {}})}));

afterEach(() => document.body.replaceChildren());

describe('native chat topbar plate', () => {
  it('keeps visibility and cleanup deterministic when the root is moved', () => {
    const onVisibilityChange = vi.fn();
    const plate = createTopbarPlate({
      modifier: 'actions',
      height: 52,
      onVisibilityChange,
      render: () => {
        const body = TopbarPlate.Body({modifier: 'actions'});
        body.append(TopbarPlate.CloseButton({modifier: 'actions'}));
        return body;
      }
    });

    document.body.append(plate.container);
    expect(plate.container.classList.contains('hide')).toBe(true);
    plate.setHidden(false);
    expect(plate.isVisible()).toBe(true);
    expect(onVisibilityChange).toHaveBeenCalledWith(true);
    plate.container.remove();
    plate.destroy();
    expect(plate.container.isConnected).toBe(false);
  });

  it('builds connected action and content slots without a framework root', () => {
    const body = TopbarPlate.Body({
      modifier: 'message',
      class: 'custom',
      children: TopbarPlate.Content({
        modifier: 'message',
        children: TopbarPlate.Title({modifier: 'message', children: 'Pinned'})
      })
    });
    const action = TopbarPlate.ActionButton({modifier: 'message', children: 'Open'});
    body.append(action);
    document.body.append(body);

    expect(body.classList.contains('pinned-message-wrapper')).toBe(true);
    expect(body.classList.contains('custom')).toBe(true);
    expect(body.querySelector('.pinned-message-title').textContent).toBe('Pinned');
    expect(body.querySelector('.pinned-message-action-button').textContent).toBe('Open');
    expect(document.querySelectorAll('[data-v-app]')).toHaveLength(0);
  });

  it('safely tolerates omitted render callback', () => {
    const plate = createTopbarPlate({modifier: 'live', height: 48});
    expect(plate.container.classList.contains('pinned-live')).toBe(true);
    expect(plate.isVisible()).toBe(false);
    plate.setHidden(false);
    expect(plate.isVisible()).toBe(true);
    plate.destroy();
  });
});
