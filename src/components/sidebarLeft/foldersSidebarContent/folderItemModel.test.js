import { getFolderItemState } from '@components/sidebarLeft/foldersSidebarContent/folderItemModel';
describe('folder item state', () => {
    it('marks the selected folder and uses the primary icon color', () => {
        expect(getFolderItemState({
            id: 4,
            notifications: { count: 2, muted: false }
        }, 4)).toEqual({
            selected: true,
            hasNotifications: true,
            badgeColor: 'primary',
            iconColor: 'primary-color'
        });
    });
    it('keeps muted counts visible with a gray badge', () => {
        expect(getFolderItemState({
            id: 4,
            notifications: { count: 3, muted: true }
        }, 0)).toEqual({
            selected: false,
            hasNotifications: true,
            badgeColor: 'gray',
            iconColor: 'folders-sidebar-item-color'
        });
    });
    it('does not render a badge for an empty notification count', () => {
        expect(getFolderItemState({ id: 4, notifications: { count: 0, muted: false } }, 0).hasNotifications).toBe(false);
    });
});
