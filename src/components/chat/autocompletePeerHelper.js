import setInnerHTML from '@helpers/dom/setInnerHTML';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import {avatarNew} from '@components/avatarNew';
import PeerTitle from '@components/peerTitle';
import Scrollable from '@components/scrollable';
import AutocompleteHelper from '@components/chat/autocompleteHelper';
import Icon from '@components/icon';
import I18n from '@lib/langPack';
import {getMiddleware} from '@helpers/middleware';
class AutocompletePeerHelper extends AutocompleteHelper {
    constructor(appendTo, controller, className, onSelect) {
        super({
            appendTo,
            controller,
            listType: 'y',
            onSelect
        });
        this.className = className;
        this.lastRenderKey = undefined;
        this.container.classList.add(AutocompletePeerHelper.BASE_CLASS, className);
        this.addEventListener('hidden', () => {
            this.lastRenderKey = undefined;
        });
    }
    init() {
        this.list = document.createElement('div');
        this.list.classList.add(AutocompletePeerHelper.BASE_CLASS + '-list', this.className + '-list');
        this.container.append(this.list);
        this.scrollable = new Scrollable(this.container);
    }
    render(data, _middleware, doNotShow) {
        if(this.init) {
            if(!data.length) {
                return;
            }
            this.init();
            this.init = null;
        }
        if(data.length) {
            const nextRenderKey = data.map((d) => `${d.peerId}:${d.name || ''}:${d.description || ''}:${d.ephemeral ? 1 : 0}`).join('\n');
            if(this.lastRenderKey !== nextRenderKey || this.list.childElementCount !== data.length) {
                const nextMiddlewareHelper = getMiddleware();
                const nextMiddleware = nextMiddlewareHelper.get();
                const elements = data.map((d) => AutocompletePeerHelper.listElement({
                    className: this.className,
                    peerId: d.peerId,
                    name: d.name,
                    description: d.description,
                    ephemeral: d.ephemeral,
                    middleware: nextMiddleware
                }));
                this.list.replaceChildren(...elements);
                this.commitMiddleware(nextMiddlewareHelper);
                this.lastRenderKey = nextRenderKey;
                if(this.scrollable) {
                    this.scrollable.scrollPosition = 0;
                }
            }
        }
        else {
            this.lastRenderKey = undefined;
        }
        if(!doNotShow) {
            this.toggle(!data.length);
        }
    }
    static listElement(options) {
        const BASE = AutocompletePeerHelper.BASE_CLASS_LIST_ELEMENT;
        options.className += '-list-element';
        const div = document.createElement('div');
        div.classList.add(BASE, options.className);
        div.dataset.peerId = '' + options.peerId;
        if (options.ephemeral) {
            div.dataset.ephemeral = '1';
        }
        const { node } = avatarNew({
            middleware: options.middleware,
            isBig: false,
            size: 30,
            peerId: options.peerId
        });
        node.classList.add(BASE + '-avatar', options.className + '-avatar');
        const name = document.createElement('div');
        name.classList.add(BASE + '-name', options.className + '-name');
        if (!options.name) {
            name.append(new PeerTitle({
                peerId: options.peerId,
                dialog: false,
                onlyFirstName: false,
                plainText: false
            }).element);
        }
        else {
            setInnerHTML(name, wrapEmojiText(options.name));
        }
        div.append(node, name);
        if (options.ephemeral) {
            const ephemeral = Icon('eyecross_outline', BASE + '-ephemeral', options.className + '-ephemeral');
            const tooltip = I18n.format('Ephemeral.CommandTooltip', true);
            ephemeral.title = tooltip;
            ephemeral.setAttribute('aria-label', tooltip);
            div.append(ephemeral);
        }
        if (options.description) {
            const description = document.createElement('div');
            description.classList.add(BASE + '-description', options.className + '-description');
            setInnerHTML(description, wrapEmojiText(options.description));
            div.append(description);
        }
        return div;
    }
}
AutocompletePeerHelper.BASE_CLASS = 'autocomplete-peer-helper';
AutocompletePeerHelper.BASE_CLASS_LIST_ELEMENT = AutocompletePeerHelper.BASE_CLASS + '-list-element';
export default AutocompletePeerHelper;
