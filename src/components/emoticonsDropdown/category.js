import { makeMediaSize } from '@helpers/mediaSize';
import mediaSizes from '@helpers/mediaSizes';
import { getMiddleware } from '@helpers/middleware';
import ButtonIcon from '@components/buttonIcon';
import { EMOJI_ELEMENT_SIZE } from '@components/emoticonsDropdown/tabs/emoji';
export const EmoticonsTabStyles = {
    Stickers: {
        getElementMediaSize: () => mediaSizes.active.esgSticker,
        padding: 3 * 2,
        gapX: 4,
        gapY: 4,
        itemsClassName: 'super-stickers'
    },
    Emoji: {
        getElementMediaSize: () => EMOJI_ELEMENT_SIZE,
        padding: 16,
        gapX: 2,
        gapY: 2,
        itemsClassName: 'super-emojis'
    },
    GIF: {
        getElementMediaSize: () => makeMediaSize(124, 124),
        padding: 4,
        gapX: 2,
        gapY: 2,
        itemsClassName: 'emoticons-gifs'
    }
};
export default class StickersTabCategory {
    constructor(options) {
        var _a, _b;
        const container = document.createElement('div');
        container.classList.add('emoji-category');
        const items = document.createElement('div');
        items.classList.add('category-items');
        let title;
        if (options.title) {
            title = document.createElement('div');
            title.classList.add('category-title');
            title.append(options.title);
        }
        let menuTab, menuTabPadding;
        if (!options.noMenuTab) {
            menuTab = ButtonIcon(undefined, { noRipple: true });
            menuTab.classList.add('menu-horizontal-div-item');
            menuTabPadding = document.createElement('div');
            menuTabPadding.classList.add('menu-horizontal-div-item-padding');
            menuTab.append(menuTabPadding);
        }
        if (title)
            container.append(title);
        container.append(items);
        this.elements = {
            container,
            title,
            items,
            menuTab,
            menuTabPadding
        };
        this.id = options.id;
        this.items = [];
        this.getContainerSize = options.getContainerSize;
        this.getElementMediaSize = options.styles.getElementMediaSize;
        this.gapX = (_a = options.styles.gapX) !== null && _a !== void 0 ? _a : 0;
        this.gapY = (_b = options.styles.gapY) !== null && _b !== void 0 ? _b : 0;
        this.middlewareHelper = options.middleware ? options.middleware.create() : getMiddleware();
    }
    setCategoryItemsHeight(itemsLength = this.items.length || this.pendingCount || 0) {
        const { width: containerWidth } = this.getContainerSize();
        const elementSize = this.getElementMediaSize().width;
        let itemsPerRow = containerWidth / elementSize;
        if (this.gapX)
            itemsPerRow -= Math.floor(itemsPerRow - 1) * this.gapX / elementSize;
        itemsPerRow = Math.floor(itemsPerRow);
        const rows = Math.ceil(itemsLength / itemsPerRow);
        let height = rows * elementSize;
        if (this.gapY)
            height += (rows - 1) * this.gapY;
        this.elements.items.style.minHeight = height + 'px';
    }
}
