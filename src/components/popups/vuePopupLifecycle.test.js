import {afterEach, describe, expect, it, vi} from 'vitest';

vi.mock('@components/animationIntersector', () => ({
  default: {checkAnimations2: vi.fn()}
}));
vi.mock('@components/popups/NativePopup.vue', () => ({default: {}}));

import {createVuePopup, withCancelButton} from '@components/popups/vuePopupLifecycle';
import {MUTE_OPTIONS} from '@components/popups/mute';

afterEach(() => vi.useRealTimers());

describe('Vue popup lifecycle', () => {
  it('keeps one canonical cancel action and the official mute durations', () => {
    const buttons = withCancelButton([{langKey: 'Send'}]);
    expect(buttons).toEqual([{langKey: 'Send'}, {langKey: 'Cancel', isCancel: true}]);
    expect(withCancelButton(buttons)).toEqual(buttons);
    expect(MUTE_OPTIONS.map(({value}) => value)).toEqual([3600, 14400, 28800, 86400, 259200, -1]);
  });

  it('passes checkbox and radio state to the default action', async() => {
    const callback = vi.fn(() => false);
    const popup = createVuePopup({
      buttons: [{id: 'confirm', callback}],
      checkboxes: [{text: 'DeleteForAll'}],
      radioOptions: [{value: 3600}],
      selectedRadio: -1
    });
    popup.toggleCheckbox('DeleteForAll', true);
    popup.selectRadio(3600);
    await popup.runDefaultAction(new Event('click'));
    expect(callback).toHaveBeenCalledWith(expect.any(Event), new Set(['DeleteForAll']), 3600);
    expect(popup.destroyed).toBe(false);
  });

  it('keeps rejected async actions open with an accessible error state', async() => {
    const popup = createVuePopup({
      buttons: [{callback: () => Promise.reject(new Error('network failed'))}]
    });
    await expect(popup.runDefaultAction(new Event('click'))).resolves.toBeUndefined();
    expect(popup.getSnapshot()).toMatchObject({error: 'network failed', loading: false});
    expect(popup.destroyed).toBe(false);
  });

  it('blocks dismissal while an action is pending and closes after it settles', async() => {
    vi.useFakeTimers();
    let resolveAction;
    const popup = createVuePopup({
      buttons: [{callback: () => new Promise((resolve) => resolveAction = resolve)}]
    });
    const action = popup.runDefaultAction(new Event('click'));
    expect(popup.getSnapshot().loading).toBe(true);
    expect(popup.requestClose()).toBe(false);
    resolveAction();
    await action;
    expect(popup.destroyed).toBe(true);
    await vi.runAllTimersAsync();
  });
});
