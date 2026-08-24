var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createRemovedUsersController } from '@components/vueTabs/removedUsersModel';
describe('removedUsersModel', () => {
    it('loads a source, exposes permissions, and disposes the selector', () => __awaiter(void 0, void 0, void 0, function* () {
        const container = document.createElement('div');
        const selectorContainer = document.createElement('div');
        const destroy = vi.fn();
        const source = {
            canChangePermissions: true,
            caption: 'Community.RemovedUsersInfo',
            createSelector: () => ({
                selector: {
                    container: selectorContainer,
                    scrollable: { container: selectorContainer },
                    destroy
                },
                loadPromise: Promise.resolve()
            }),
            openAddParticipant: vi.fn(),
            attachSelectorBehavior: vi.fn()
        };
        const tab = {
            container,
            content: container,
            middleware: () => true,
            managers: {},
            slider: {},
            header: document.createElement('div'),
            close: () => true,
            setConfirmationGuard: () => { }
        };
        const controller = createRemovedUsersController({
            tab,
            payload: { chatId: 10 },
            sourceFactories: { chat: () => __awaiter(void 0, void 0, void 0, function* () { return source; }), community: () => __awaiter(void 0, void 0, void 0, function* () { return source; }) }
        });
        yield controller.start();
        expect(controller.getSnapshot()).toMatchObject({ isReady: true, canChangePermissions: true });
        controller.openAddParticipant();
        expect(source.openAddParticipant).toHaveBeenCalledOnce();
        controller.dispose();
        expect(destroy).toHaveBeenCalledOnce();
    }));
});
