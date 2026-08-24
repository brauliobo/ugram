import {createFolderReorderController} from '@components/folderReorderController';

function keyEvent(key) {
    return {key, preventDefault: vi.fn()};
}

describe('folder keyboard reorder controller', () => {
    it('supports pickup, arrows, Home/End, placement, focus, and announcements', async() => {
        let order = [0, 2, 3, 4];
        const commitOrder = vi.fn();
        const focus = vi.fn();
        const announce = vi.fn();
        const setActive = vi.fn();
        const controller = createFolderReorderController({
            getOrder: () => order,
            getLockedIds: () => [0],
            isLocked: (id) => id === 0,
            getName: (id) => `Folder ${id}`,
            applyOrder: (next) => order = next,
            commitOrder,
            announce,
            focus,
            setActive
        });
        controller.handleKeydown(keyEvent(' '), 3);
        controller.handleKeydown(keyEvent('ArrowUp'), 3);
        await Promise.resolve();
        expect(order).toEqual([0, 3, 2, 4]);
        controller.handleKeydown(keyEvent('End'), 3);
        expect(order).toEqual([0, 2, 4, 3]);
        controller.handleKeydown(keyEvent('Enter'), 3);
        expect(commitOrder).toHaveBeenCalledOnce();
        expect(commitOrder).toHaveBeenCalledWith([0, 2, 4, 3]);
        expect(focus).toHaveBeenCalledWith(3);
        expect(announce).toHaveBeenCalledWith('Moved Folder 3 to position 4 of 4');
        expect(setActive).toHaveBeenLastCalledWith(undefined);
    });

    it('cancels to the starting order and never picks up locked All Chats', () => {
        let order = [0, 2, 3];
        const commitOrder = vi.fn();
        const controller = createFolderReorderController({
            getOrder: () => order,
            getLockedIds: () => [0],
            isLocked: (id) => id === 0,
            getName: String,
            applyOrder: (next) => order = next,
            commitOrder,
            announce: vi.fn(),
            focus: vi.fn(),
            setActive: vi.fn()
        });
        controller.handleKeydown(keyEvent('Enter'), 0);
        expect(controller.activeId).toBeUndefined();
        controller.handleKeydown(keyEvent('Enter'), 2);
        controller.handleKeydown(keyEvent('ArrowDown'), 2);
        controller.handleKeydown(keyEvent('Escape'), 2);
        expect(order).toEqual([0, 2, 3]);
        expect(commitOrder).not.toHaveBeenCalled();
    });
});
