import {describe, expect, it, vi} from 'vitest';
import {createValueController} from '@components/chat/bubbleStateControllers';
import {createChecklistController} from './checklistController';

function createMessage(overrides = {}) {
  return {
    fromId: 7,
    media: {
      _: 'messageMediaToDo',
      completions: [],
      todo: {
        list: [{id: 1, title: {entities: [], text: 'First'}}],
        pFlags: {others_can_complete: true},
        title: {entities: [], text: 'Tasks'}
      }
    },
    mid: 12,
    ...overrides
  };
}

function createActions() {
  return {
    isPremium: vi.fn(() => true),
    showPremium: vi.fn(),
    toast: vi.fn(),
    updateTodo: vi.fn(),
    wrapPeerTitle: vi.fn(async() => 'Alice')
  };
}

describe('native checklist controller', () => {
  it('publishes message edits and toggles the updated task state', async() => {
    const messageController = createValueController(createMessage());
    const actions = createActions();
    const controller = createChecklistController({actions, messageController, out: false, peerId: 99});
    const listener = vi.fn();
    controller.subscribe(listener);

    messageController.set(createMessage({
      media: {
        ...createMessage().media,
        completions: [{completed_by: {user_id: 7}, id: 1}]
      }
    }));
    await controller.toggleTask(1);

    expect(listener).toHaveBeenCalledOnce();
    expect(controller.getSnapshot().isFullyCompleted).toBe(true);
    expect(actions.updateTodo).toHaveBeenCalledWith({action: 'uncomplete', mid: 12, peerId: 99, taskId: 1});
  });

  it('preserves forwarded, personal and premium restrictions', async() => {
    const actions = createActions();
    const messageController = createValueController(createMessage({fwd_from: {from_id: {user_id: 4}}}));
    const forwarded = createChecklistController({actions, messageController, out: false, peerId: 99});
    await forwarded.toggleTask(1);
    expect(actions.toast).toHaveBeenLastCalledWith({langPackKey: 'ChecklistReadonlyForwarded'});

    messageController.set(createMessage({media: {...createMessage().media, todo: {...createMessage().media.todo, pFlags: {}}}}));
    await forwarded.toggleTask(1);
    expect(actions.wrapPeerTitle).toHaveBeenCalledWith({peerId: 7});
    expect(actions.toast).toHaveBeenLastCalledWith({langPackArguments: ['Alice'], langPackKey: 'ChecklistReadonlyPersonal'});

    const premiumActions = createActions();
    premiumActions.isPremium.mockReturnValue(false);
    const premium = createChecklistController({actions: premiumActions, messageController: createValueController(createMessage()), out: false, peerId: 99});
    await premium.toggleTask(1);
    expect(premiumActions.showPremium).toHaveBeenCalledOnce();
    expect(premiumActions.updateTodo).not.toHaveBeenCalled();
  });

  it('stops publishing edits after disposal', () => {
    const messageController = createValueController(createMessage());
    const controller = createChecklistController({actions: createActions(), messageController, out: false, peerId: 99});
    const listener = vi.fn();
    controller.subscribe(listener);
    controller.dispose();
    messageController.set(createMessage({mid: 13}));
    expect(listener).not.toHaveBeenCalled();
  });
});
