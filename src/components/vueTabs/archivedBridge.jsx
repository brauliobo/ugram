var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { render } from 'solid-js/web';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import { getArchiveContextMenuButtons } from '@components/archiveDialogContextMenu';
import appDialogsManager from '@lib/appDialogsManager';
import { FOLDER_ID_ARCHIVE } from '@appManagers/constants';
import StoriesList from '@components/stories/list';
import { fastSmoothScrollToStart } from '@helpers/fastSmoothScroll';
function createDialogList(filterId) {
    if (!appDialogsManager.xds[filterId]) {
        const { ul, scrollable } = appDialogsManager.l({
            title: undefined,
            id: filterId,
            localId: filterId
        });
        scrollable.append(ul);
    }
    const list = appDialogsManager.xds[filterId];
    return {
        scrollable: list.scrollable,
        clear: () => list.clear(),
        destroy: () => {
            list.destroy();
            delete appDialogsManager.xds[filterId];
        }
    };
}
function mountStoriesList(options) {
    const dispose = render(() => StoriesList({
        foldInto: options.foldInto,
        setScrolledOn: options.setScrolledOn,
        getScrollable: options.getScrollable,
        listenWheelOn: options.listenWheelOn,
        archive: true,
        offsetX: -64,
        resizeCallback: () => { },
        onExpand: () => {
            fastSmoothScrollToStart(options.getScrollable(), 'y');
            options.onExpand();
        }
    }), options.container);
    return {
        element: options.container,
        destroy: dispose
    };
}
export function createArchivedLegacyBridge() {
    return {
        getCurrentFilterId: () => appDialogsManager.filterId,
        createDialogList,
        setActiveFilter: (filterId) => __awaiter(this, void 0, void 0, function* () {
            yield appDialogsManager.setFilterIdAndChangeTab(filterId);
        }),
        mountStoriesList,
        createMenu: (tab) => ({
            element: ButtonMenuToggle({
                listenerSetter: tab.listenerSetter,
                icon: 'more',
                buttons: getArchiveContextMenuButtons(),
                direction: 'bottom-left'
            })
        })
    };
}
export const ARCHIVED_FILTER_ID = FOLDER_ID_ARCHIVE;
