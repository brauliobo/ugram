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
// the module pulls the whole menu machinery in, none of which the helper touches
vi.mock('@helpers/contextMenuController', () => ({ default: {} }));
vi.mock('@components/buttonIcon', () => ({ default: () => document.createElement('div') }));
vi.mock('@components/buttonMenu', () => ({ default: () => document.createElement('div') }));
import { createButtonMenuVisibility } from '@components/buttonMenuToggle';
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const button = (verify) => ({
    icon: 'edit',
    text: 'Community.Edit',
    onClick: () => { },
    verify
});
describe('createButtonMenuVisibility', () => {
    it('hides the trigger while every item fails its verify', () => __awaiter(void 0, void 0, void 0, function* () {
        const element = document.createElement('div');
        let canEdit = false;
        const update = createButtonMenuVisibility(element, [button(() => canEdit)]);
        update();
        yield flush();
        expect(element.classList.contains('hide')).toBe(true);
        canEdit = true;
        update();
        yield flush();
        expect(element.classList.contains('hide')).toBe(false);
    }));
    it('keeps the trigger hidden while the caller asks for it', () => __awaiter(void 0, void 0, void 0, function* () {
        const element = document.createElement('div');
        let hidden = true;
        const update = createButtonMenuVisibility(element, [button(() => true)], () => hidden);
        update();
        yield flush();
        expect(element.classList.contains('hide')).toBe(true);
        hidden = false;
        update();
        yield flush();
        expect(element.classList.contains('hide')).toBe(false);
    }));
    it('ignores a check that a newer one has already replaced', () => __awaiter(void 0, void 0, void 0, function* () {
        const element = document.createElement('div');
        let resolveFirst;
        let isFirst = true;
        const update = createButtonMenuVisibility(element, [button(() => {
                if (!isFirst) {
                    return false;
                }
                isFirst = false;
                return new Promise((resolve) => resolveFirst = resolve);
            })]);
        update();
        update();
        yield flush();
        expect(element.classList.contains('hide')).toBe(true);
        resolveFirst(true);
        yield flush();
        expect(element.classList.contains('hide')).toBe(true);
    }));
});
