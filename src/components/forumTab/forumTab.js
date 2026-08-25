import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import handleTabSwipe from '@helpers/dom/handleTabSwipe';
import liteMode from '@helpers/liteMode';
import safeAssign from '@helpers/object/safeAssign';
import pause from '@helpers/schedulers/pause';
import appDialogsManager from '@lib/appDialogsManager';
import { logger } from '@lib/logger';
import ButtonIcon from '@components/buttonIcon';
import Icon from '@components/icon';
import appSidebarLeft from '@components/sidebarLeft';
import { MAX_SIDEBAR_WIDTH } from '@helpers/updateColumnWidths';
import SetTransition from '@components/singleTransition';
import { SliderSuperTabEventable } from '@components/sliderTab';
import { Register } from '@components/forumTab/register';
import rootScope from '@lib/rootScope';
import { isDialog } from '@lib/appManagers/utils/dialogs/isDialog';
export class ForumTab extends SliderSuperTabEventable {
    constructor() {
        super(...arguments);
        this._close = () => {
            if (!this.slider) {
                appDialogsManager.toggleForumTab(undefined, this);
            }
            else {
                this.close();
            }
        };
        this.getRectFromForPlaceholder = () => {
            const isFloating = !this.slider;
            return () => {
                const sidebarRect = appSidebarLeft.rect;
                const paddingY = 56;
                const paddingX = isFloating ? 80 : 0;
                const isCollapsed = appSidebarLeft.isCollapsed();
                const originalWidth = isCollapsed ? MAX_SIDEBAR_WIDTH : sidebarRect.width;
                const width = isFloating ? originalWidth - paddingX : originalWidth;
                return {
                    top: paddingY,
                    right: sidebarRect.right,
                    bottom: 0,
                    left: paddingX,
                    width,
                    height: sidebarRect.height - paddingY
                };
            };
        };
    }
    async toggle(value) {
        if (this.triggerAsyncInit) {
            await this.triggerAsyncInit();
        }
        SetTransition({
            element: this.container,
            className: 'is-visible',
            forwards: value,
            duration: 300,
            onTransitionEnd: !value ? () => {
                this.onCloseAfterTimeout();
            } : undefined,
            useRafs: this.firstTime ? (this.firstTime = undefined, 2) : undefined
        });
    }
    syncInit() {
        this.listenerSetter.add(rootScope)('dialog_drop', (dialog) => {
            if (isDialog(dialog) && this.peerId === dialog.peerId) {
                this._close();
            }
        });
    }
    async asyncInit() {
        var _a;
        (_a = this.xd) === null || _a === void 0 ? void 0 : _a.onChatsScroll();
    }
    async onSearchClick() {
        appSidebarLeft.closeEverythingInside();
        if (liteMode.isAvailable('animations'))
            await pause(400);
        appSidebarLeft.initSearch().openWithPeerId(this.peerId);
    }
    init(options) {
        safeAssign(this, options);
        this.log = logger('FORUM');
        this.firstTime = true;
        this.container.classList.add('topics-container');
        const isFloating = !this.slider;
        if (isFloating) {
            this.closeBtn.replaceChildren(Icon('close'));
            this.container.classList.add('active', 'is-floating');
            attachClickEvent(this.closeBtn, this._close, { listenerSetter: this.listenerSetter });
        }
        this.rows = document.createElement('div');
        this.rows.classList.add('sidebar-header__rows');
        this.subtitle = document.createElement('div');
        this.subtitle.classList.add('sidebar-header__subtitle');
        this.title.replaceWith(this.rows);
        this.rows.append(this.title, this.subtitle);
        if (IS_TOUCH_SUPPORTED) {
            handleTabSwipe({
                element: this.container,
                onSwipe: this._close,
                middleware: this.middlewareHelper.get()
            });
        }
        this.searchButton = ButtonIcon('search');
        attachClickEvent(this.searchButton, () => this.onSearchClick());
        this.header.append(this.searchButton);
        this.syncInit();
        if (this.xd) {
            this.xd.getRectFromForPlaceholder = this.getRectFromForPlaceholder;
        }
        if (!isFloating) {
            return this.triggerAsyncInit();
        }
    }
    // an avatar slot in front of the header rows, for tabs that want one
    createHeaderAvatar() {
        const avatar = document.createElement('div');
        avatar.classList.add('sidebar-header__avatar');
        this.rows.before(avatar);
        return this.headerAvatar = avatar;
    }
    async triggerAsyncInit() {
        this.triggerAsyncInit = undefined;
        return this.asyncInit();
    }
    onCloseAfterTimeout() {
        var _a;
        super.onCloseAfterTimeout();
        (_a = this.xd) === null || _a === void 0 ? void 0 : _a.destroy();
    }
}
ForumTab.register = new Register;
