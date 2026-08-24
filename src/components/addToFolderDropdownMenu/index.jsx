import { createComputed, createEffect, createMemo, createSelector, createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import { IS_MOBILE } from '@environment/userAgent';
import { CLICK_EVENT_NAME } from '@helpers/dom/clickEvent';
import { i18n } from '@lib/langPack';
import defineSolidElement from '@lib/solidjs/defineSolidElement';
import appNavigationController from '@components/appNavigationController';
import { IconTsx } from '@components/iconTsx';
import Scrollable from '@components/scrollable2';
import { createFolderItems, createSearchableFolders, useInputKeydown, useToggleDialogInFilter, useTooltipHint } from '@components/addToFolderDropdownMenu/hooks';
import styles from '@components/addToFolderDropdownMenu/styles.module.scss';
import { fetchDialogFilters } from '@components/addToFolderDropdownMenu/utils';
if (import.meta.hot)
    import.meta.hot.accept();
const MAX_VISIBLE_SCROLL_ITEMS = 6;
const HAVE_SCROLL_WHEN_ABOVE = 8; // and search too
const AddToFolderDropdownMenu = defineSolidElement({
    name: 'add-to-folder-dropdown-menu',
    component: (props, _, controls) => {
        //
        props.element.classList.add('btn-menu', styles.Container);
        let infoIcon, label, thumb;
        const [search, setSearch] = createSignal('');
        const [selected, setSelected] = createSignal();
        const [selectableFolders, setSelectableFolders] = createSignal([]);
        const isInFilter = createSelector(() => props.dialog, (filter, dialog) => !!(dialog === null || dialog === void 0 ? void 0 : dialog[`index_${filter.localId}`]));
        const selectedFilter = createMemo(() => { var _a; return (_a = selectableFolders()[selected()]) === null || _a === void 0 ? void 0 : _a.filter; });
        const isSelected = createSelector(() => { var _a; return (_a = selectedFilter()) === null || _a === void 0 ? void 0 : _a.id; });
        const renderAsScrollable = createMemo(() => props.filters.length > HAVE_SCROLL_WHEN_ABOVE);
        const toggleDialogInFilter = useToggleDialogInFilter({
            dialog: () => props.dialog,
            onNewDialog: (newDialog) => {
                var _a;
                props.dialog = newDialog;
                (_a = props.onNewDialog) === null || _a === void 0 ? void 0 : _a.call(props, newDialog);
            },
            isInFilter
        });
        const folderItems = createFolderItems({
            filters: () => props.filters,
            isInFilter,
            isSelected,
            onToggle: toggleDialogInFilter,
            currentFilter: props.currentFilter
        });
        const searchableFolders = createSearchableFolders({
            folderItems,
            search,
            isSelected,
            setSelected
        });
        const { showHint, closeAndDisableTooltip } = useTooltipHint({ pivot: () => infoIcon });
        controls.closeTooltip = closeAndDisableTooltip;
        const onInputKeyDown = useInputKeydown({
            search,
            setSearch,
            selected,
            setSelected,
            selectedFilter,
            currentFilter: props.currentFilter,
            onToggle: toggleDialogInFilter,
            visibleFoldersCount: () => searchableFolders().visibleFoldersCount
        });
        onMount(() => {
            thumb === null || thumb === void 0 ? void 0 : thumb.addEventListener(CLICK_EVENT_NAME, e => {
                e.stopPropagation();
            }, true);
        });
        // Prevent calling renderedFolders before initialization
        createComputed(() => {
            setSelectableFolders(searchableFolders().folders);
        });
        createEffect(() => {
            if (typeof selected() !== 'number')
                label === null || label === void 0 ? void 0 : label.scrollIntoView({ block: 'center' });
        });
        createEffect(() => {
            props.element.classList.toggle(styles.withScrollable, renderAsScrollable());
        });
        const cleanupEscapeHandler = appNavigationController.registerEscapeHandler(() => !search());
        onCleanup(() => {
            var _a;
            (_a = props.onCleanup) === null || _a === void 0 ? void 0 : _a.call(props);
            cleanupEscapeHandler();
        });
        const Items = () => (<For each={searchableFolders().folders}>
        {(folder) => folder.buttonMenuItem}
      </For>);
        return (<Show when={renderAsScrollable()} fallback={<Items />}>
        <div class={styles.ScrollableContainer} classList={{
                [styles.mobile]: IS_MOBILE
            }} style={{ '--max-visible-items': MAX_VISIBLE_SCROLL_ITEMS }}>
          <Show when={!IS_MOBILE}>
            <input class={styles.Input} value={search()} onInput={e => void setSearch(e.target.value)} onBlur={(e) => {
                e.target.focus();
            }} onKeyDown={onInputKeyDown} ref={(el) => void setTimeout(() => void el.focus(), 100)}/>
          </Show>
          <Show when={!searchableFolders().visibleFoldersCount}>
            {(() => {
                const el = i18n('AddToFolderEmptySearchResult');
                el.classList.add(styles.EmptySearchTip);
                return el;
            })()}
          </Show>
          <Scrollable class={styles.Scrollable} thumbRef={(el) => void (thumb = el)}>
            <Show when={!IS_MOBILE}>
              <div ref={label} class={styles.Label} onPointerEnter={showHint}>
                {(() => {
                const el = i18n('AddToFolderSearch');
                el.classList.add(styles.LabelText);
                return el;
            })()}
                <IconTsx ref={infoIcon} icon='info'/>
              </div>
            </Show>

            <Items />
          </Scrollable>
        </div>
      </Show>);
    }
});
export { fetchDialogFilters };
export default AddToFolderDropdownMenu;
