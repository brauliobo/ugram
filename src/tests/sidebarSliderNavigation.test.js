var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { describe, expect, it, vi } from 'vitest';
import SidebarSlider from '@components/slider';
function createSlider(historyTabIds) {
    const onCloseTab = vi.fn();
    const closeTab = vi.fn((id, animate, isNavigation) => {
        if (historyTabIds[historyTabIds.length - 1] !== id) {
            return false;
        }
        historyTabIds.pop();
        onCloseTab(id, animate, isNavigation);
        return true;
    });
    const slider = Object.assign(Object.create(SidebarSlider.prototype), {
        _selectTab: vi.fn(),
        canHideFirst: true,
        closeTab,
        historyTabIds,
        onCloseTab,
        tabs: new Map(historyTabIds.map((tab) => [tab, tab]))
    });
    return { onCloseTab, slider };
}
describe('SidebarSlider closeTabsUntilTab', () => {
    it('closes only the tabs above the target', () => __awaiter(void 0, void 0, void 0, function* () {
        const target = { id: 'community' };
        const edit = { id: 'edit' };
        const members = { id: 'members' };
        const history = [target, edit, members];
        const { onCloseTab, slider } = createSlider(history);
        yield expect(slider.closeTabsUntilTab(target)).resolves.toBe(true);
        expect(history).toEqual([target]);
        expect(onCloseTab.mock.calls.map(([tab]) => tab)).toEqual([members, edit]);
    }));
    it('stops at a rejected confirmation and keeps that tab open', () => __awaiter(void 0, void 0, void 0, function* () {
        const target = { id: 'community' };
        const guarded = {
            id: 'edit',
            isConfirmationNeededOnClose: vi.fn(() => Promise.reject(new Error('cancelled')))
        };
        const members = { id: 'members' };
        const history = [target, guarded, members];
        const { onCloseTab, slider } = createSlider(history);
        yield expect(slider.closeTabsUntilTab(target)).resolves.toBe(false);
        expect(history).toEqual([target, guarded]);
        expect(onCloseTab).toHaveBeenCalledOnce();
        expect(onCloseTab).toHaveBeenCalledWith(members, undefined, false);
        expect(guarded.isConfirmationNeededOnClose).toHaveBeenCalledOnce();
    }));
    it('does not alter history when the target is absent', () => __awaiter(void 0, void 0, void 0, function* () {
        const tab = { id: 'edit' };
        const history = [tab];
        const { onCloseTab, slider } = createSlider(history);
        yield expect(slider.closeTabsUntilTab({ id: 'missing' }))
            .resolves.toBe(false);
        expect(history).toEqual([tab]);
        expect(onCloseTab).not.toHaveBeenCalled();
    }));
});
