var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createMemo, createSignal, onCleanup, Show } from 'solid-js';
import { unwrap } from 'solid-js/store';
import { Transition } from 'solid-transition-group';
import contextMenuController from '@helpers/contextMenuController';
import { CLICK_EVENT_NAME } from '@helpers/dom/clickEvent';
import noop from '@helpers/noop';
import createMiddleware from '@helpers/solid/createMiddleware';
import { isDialog } from '@appManagers/utils/dialogs/isDialog';
import { i18n } from '@lib/langPack';
import rootScope from '@lib/rootScope';
import { ButtonMenuItem } from '@components/buttonMenu';
import { IconTsx } from '@components/iconTsx';
import extractEmojiFromFilterTitle from '@components/sidebarLeft/foldersSidebarContent/extractEmojiFromFilterTitle';
import FolderAnimatedIcon from '@components/sidebarLeft/foldersSidebarContent/folderAnimatedIcon';
import { getIconForFilter } from '@components/sidebarLeft/foldersSidebarContent/utils';
import showTooltip from '@components/tooltip';
import kindaFuzzyFinder from '@components/addToFolderDropdownMenu/kindaFuzzyFinder';
import styles from '@components/addToFolderDropdownMenu/styles.module.scss';
import { addToFilter, highlightTextNodes, log, removeFromFilter, wrapFolderTitleInSpan } from '@components/addToFolderDropdownMenu/utils';
const MIN_FUZZY_SCORE = 0.25;
export const createButtonMenuIcon = ({ filter, isChecked, docId, emoji }) => {
    var _a;
    const [failedToFetchIcon, setFailedToFetchIcon] = createSignal(false);
    return (<span class={`btn-menu-item-icon ${styles.ItemIcon}`}>
      <Show when={(docId || emoji) && !failedToFetchIcon()} fallback={<IconTsx icon={getIconForFilter(filter)}/>}>
        <FolderAnimatedIcon managers={rootScope.managers} color='primary-text-color' docId={docId} emoji={emoji} size={20} onFail={() => setFailedToFetchIcon(true)} dontAnimate={(_a = filter.pFlags) === null || _a === void 0 ? void 0 : _a.title_noanimate}/>
      </Show>
      <Transition enterActiveClass={styles.AppearZoomEnterActive} exitActiveClass={styles.AppearZoomEnterActive} enterClass={styles.AppearZoomEnter} exitToClass={styles.AppearZoomExitTo}>
        <Show when={isChecked()}>
          <span class={styles.ItemIconCheck}>
            <IconTsx icon='check'/>
          </span>
        </Show>
      </Transition>
    </span>);
};
export const createButtonMenuLabel = ({ label, isSelected }) => (<span class={styles.ItemLabel}>
    {label}
    <Show when={isSelected()}>
      <IconTsx icon='enter' class={styles.ItemLabelEnter}/>
    </Show>
  </span>);
export const createFolderItems = ({ filters, isInFilter, isSelected, onToggle, currentFilter }) => createMemo(() => {
    const middleware = createMiddleware();
    log.debug('creating folder items');
    onCleanup(() => {
        log.debug('destroying folder items middleware');
        middleware.destroy();
    });
    return filters().map((filter) => {
        var _a, _b;
        const extractedTitle = extractEmojiFromFilterTitle(filter.title);
        const { span, charSpansGroups } = wrapFolderTitleInSpan(extractedTitle.text, middleware.get());
        span.classList.add(styles.ItemLabelText);
        const options = {
            iconElement: createButtonMenuIcon({ filter, isChecked: () => isInFilter(filter), docId: extractedTitle.docId, emoji: extractedTitle.emoji }),
            textElement: createButtonMenuLabel({ label: span, isSelected: () => isSelected(filter.id) }),
            onClick: noop
        };
        const buttonMenuItem = ButtonMenuItem(options);
        (_a = options.element) === null || _a === void 0 ? void 0 : _a.addEventListener(CLICK_EVENT_NAME, (e) => __awaiter(void 0, void 0, void 0, function* () {
            if (e.shiftKey && currentFilter() !== filter.id)
                e.stopPropagation();
            onToggle(filter);
        }), true);
        (_b = options.element) === null || _b === void 0 ? void 0 : _b.classList.add(styles.Item);
        createEffect(() => {
            var _a;
            if (!isSelected(filter.id))
                return;
            (_a = options.element) === null || _a === void 0 ? void 0 : _a.classList.add(styles.selected);
            onCleanup(() => { var _a; return void ((_a = options.element) === null || _a === void 0 ? void 0 : _a.classList.remove(styles.selected)); });
        });
        return {
            filter,
            textContent: span.textContent,
            buttonMenuItem,
            element: options.element,
            charSpansGroups
        };
    });
});
export const useToggleDialogInFilter = ({ dialog, onNewDialog, isInFilter }) => {
    let hasRequestInProgress = false;
    return (filter) => __awaiter(void 0, void 0, void 0, function* () {
        if (hasRequestInProgress || !filter)
            return;
        const unwrapped = unwrap(filter);
        hasRequestInProgress = true;
        try {
            yield (isInFilter(filter) ? removeFromFilter(unwrapped, dialog().peerId) : addToFilter(unwrapped, dialog().peerId));
            const newDialog = yield rootScope.managers.dialogsStorage.getAnyDialog(dialog().peerId);
            if (!isDialog(newDialog))
                return;
            onNewDialog(newDialog);
        }
        catch (_a) { }
        finally {
            hasRequestInProgress = false;
        }
    });
};
export const createSearchableFolders = ({ folderItems, search, isSelected, setSelected }) => createMemo(() => {
    if (!search())
        return {
            folders: folderItems(),
            visibleFoldersCount: folderItems().length
        };
    const fuzziedFolders = folderItems().map((src) => ({
        finderResult: kindaFuzzyFinder(src.textContent, search()),
        src
    }));
    const sortedFolders = fuzziedFolders
        .sort(({ finderResult: { found: found1, score: score1 } }, { finderResult: { found: found2, score: score2 } }) => score1 === score2 ? (found1[0] || 0) - (found2[0] || 0) : score2 - score1);
    setSelected(0);
    onCleanup(() => void setSelected());
    const visibleFoldersCount = sortedFolders.filter(({ src, finderResult }) => {
        if (finderResult.score >= MIN_FUZZY_SCORE) {
            createEffect(() => {
                if (isSelected(src.filter.id))
                    src.element.scrollIntoView({ block: 'center' });
            });
            highlightTextNodes(src.charSpansGroups, finderResult.found);
            return true;
        }
        src.buttonMenuItem.forEach(el => el.classList.add(styles.Hidden));
        onCleanup(() => void src.buttonMenuItem.forEach(el => el.classList.remove(styles.Hidden)));
    }).length;
    return {
        folders: sortedFolders.map(({ src }) => src),
        visibleFoldersCount
    };
});
export const useTooltipHint = ({ pivot }) => {
    let closeTooltip = noop;
    setTimeout(() => {
        closeTooltip = undefined;
    }, 200); // wait opening animation
    onCleanup(() => {
        closeTooltip === null || closeTooltip === void 0 ? void 0 : closeTooltip();
    });
    const showHint = () => {
        if (closeTooltip)
            return;
        closeTooltip = showTooltip({
            element: pivot(),
            vertical: 'top',
            textElement: i18n('AddToFolderTip'),
            lighter: true,
            auto: true,
            useOverlay: false,
            onClose: () => {
                closeTooltip = undefined;
            }
        }).close;
    };
    const closeAndDisableTooltip = () => {
        closeTooltip === null || closeTooltip === void 0 ? void 0 : closeTooltip();
        closeTooltip = noop; // prevent further opening of the tooltip
    };
    return {
        showHint,
        closeAndDisableTooltip
    };
};
export const useInputKeydown = ({ search, setSearch, selected, setSelected, selectedFilter, currentFilter, onToggle, visibleFoldersCount }) => {
    return (e) => {
        if (['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'Enter'].includes(e.code))
            e.preventDefault();
        if (e.code === 'Escape') {
            if (search())
                setSearch('');
            else
                contextMenuController.close();
        }
        if (e.code === 'Enter' && selectedFilter()) {
            onToggle(selectedFilter());
            if (!e.shiftKey || currentFilter() === selectedFilter().id)
                contextMenuController.close();
            return;
        }
        if (typeof selected() !== 'number')
            return;
        const increment = ['ArrowUp', 'ArrowLeft'].includes(e.code) ? -1 : ['ArrowDown', 'ArrowRight'].includes(e.code) ? 1 : 0;
        setSelected(prev => (prev + increment + visibleFoldersCount()) % visibleFoldersCount());
    };
};
