var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { FOLDER_ID_ALL, FOLDER_ID_ARCHIVE } from '@appManagers/constants';
import { createArchivedController } from '@components/vueTabs/archivedModel';
describe('archivedModel', () => {
    it('activates the archive list and restores the previous folder exactly once', () => __awaiter(void 0, void 0, void 0, function* () {
        const active = [];
        let cleared = 0;
        let destroyed = 0;
        const bridge = {
            getCurrentFilterId: () => FOLDER_ID_ALL,
            createDialogList: () => __awaiter(void 0, void 0, void 0, function* () {
                return ({
                    scrollable: { container: document.createElement('div'), attachBorderListeners: () => { } },
                    clear: () => cleared++,
                    subscribe: (listener) => {
                        listener(2);
                        return () => { };
                    },
                    destroy: () => destroyed++
                });
            }),
            setActiveFilter: (filterId) => __awaiter(void 0, void 0, void 0, function* () {
                active.push(filterId);
            }),
            mountStoriesList: () => __awaiter(void 0, void 0, void 0, function* () { return ({ element: document.createElement('div'), destroy: () => { } }); }),
            createMenu: () => __awaiter(void 0, void 0, void 0, function* () { return ({ element: document.createElement('div') }); })
        };
        const controller = createArchivedController({
            filterId: FOLDER_ID_ARCHIVE,
            previousFilterId: FOLDER_ID_ALL,
            bridge
        });
        yield controller.open();
        expect(controller.getSnapshot()).toMatchObject({isReady: true, itemCount: 2, isEmpty: false});
        expect(active).toEqual([FOLDER_ID_ARCHIVE]);
        expect(cleared).toBe(1);
        yield controller.dispose();
        yield controller.dispose();
        expect(active).toEqual([FOLDER_ID_ARCHIVE, FOLDER_ID_ALL]);
        expect(destroyed).toBe(1);
    }));
});
