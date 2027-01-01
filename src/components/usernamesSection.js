import {BackendErrorKind} from '@backend/model';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import positionElementByIndex from '@helpers/dom/positionElementByIndex';
import Sortable from '@helpers/dom/sortable';
import noop from '@helpers/noop';
import SortedList from '@helpers/sortedList';
import { i18n } from '@lib/langPack';
import confirmationPopup from '@components/confirmationPopup';
import Icon from '@components/icon';
import Row from '@components/row';
import SettingSection from '@components/settingSection';
import backend, {BACKEND_EVENTS} from '@backend';
const CLASS_NAME = 'usernames';
export class UsernameRow extends Row {
    constructor(isLink, icon = 'limit_link', color, titleRight, subtitleRight) {
        super({
            title: true,
            subtitle: true,
            clickable: true,
            titleRight,
            subtitleRight
        });
        if (isLink) {
            this.title.classList.add('text-bold');
            this.container.classList.add('is-link');
        }
        this.container.classList.add(CLASS_NAME + '-username');
        this.subtitle.classList.add(CLASS_NAME + '-username-status');
        const media = this.createMedia('abitbigger');
        media.classList.add(CLASS_NAME + '-username-icon', 'avatar-gradient');
        if (color)
            media.dataset.color = color;
        if (isLink && icon === 'link_paid')
            this.container.classList.add('is-paid');
        media.append(Icon(icon));
    }
}
export default class UsernamesSection extends SettingSection {
    // public section: SettingSection;
    constructor(options) {
        /* const section = this.section = new SettingSection */ super({
            name: 'UsernamesProfileHeader',
            caption: backend.model.peer.isBot(options.peer) ? 'UsernamesBotHelp' : (!options.peerId.isUser() ? 'UsernamesChannelHelp' : 'UsernamesProfileHelp')
        });
        const { peerId, peer, usernameInputField, listenerSetter, middleware } = options;
        const channelId = peerId.isUser() ? undefined : peerId.toChatId();
        const botId = backend.model.peer.isBot(options.peer) ? peerId.toUserId() : undefined;
        if (botId) {
            usernameInputField.container.classList.add('disable-hover');
        }
        const section = this;
        const list = document.createElement('div');
        list.classList.add(CLASS_NAME);
        let _usernames;
        const sortedList = new SortedList({
            getIndex: (element) => _usernames.length - _usernames.findIndex((username) => username.username === element.id),
            onDelete: (element) => {
                element.row.container.remove();
            },
            onSort: (element, idx) => {
                positionElementByIndex(element.row.container, list, idx);
            },
            onElementCreate: (base) => {
                const username = _usernames.find((username) => username.username === base.id);
                const row = new UsernameRow();
                row.title.textContent = '@' + username.username;
                const editable = backend.model.peer.isUsernameEditable(username);
                const active = backend.model.peer.isUsernameActive(username);
                if (editable)
                    row.container.dataset.editable = '1';
                row.makeSortable();
                changeActive(row, active);
                base.row = row;
                return base;
            },
            middleware
        });
        const changeActive = (row, active) => {
            row.subtitle.replaceChildren(i18n(row.container.dataset.editable ? (botId ? 'UsernameLinkBotUsername' : 'UsernameLinkEditable') : (active ? 'UsernameLinkActive' : 'UsernameLinkInactive')));
            row.container.classList.toggle('active', active);
            row.toggleSorting(active);
        };
        const applyUsernames = (usernames = []) => {
            _usernames = usernames;
            sortedList.getAll().forEach((element) => {
                if (!usernames.some((username) => username.username === element.id)) {
                    sortedList.delete(element.id);
                }
            });
            usernames.forEach((username) => {
                if (!sortedList.has(username.username)) {
                    sortedList.add(username.username);
                }
                else {
                    const element = sortedList.get(username.username);
                    sortedList.update(username.username, element);
                    changeActive(element.row, backend.model.peer.isUsernameActive(username));
                }
            });
            section.container.classList.toggle('hide', !sortedList.getAll().size);
        };
        applyUsernames(peer.usernames);
        listenerSetter.own(backend.events.on(BACKEND_EVENTS.PEER_TITLE_EDIT, async ({ peerId: _peerId }) => {
            if (_peerId !== peerId) {
                return;
            }
            const peer = await backend.peers.get(peerId);
            applyUsernames(peer.usernames);
        }));
        let cancelClick = false;
        attachClickEvent(list, async (e) => {
            if (cancelClick) {
                cancelClick = false;
                return;
            }
            const container = findUpAsChild(e.target, list);
            if (!container) {
                return;
            }
            if (container.dataset.editable) {
                if (!botId) {
                    placeCaretAtEnd(usernameInputField.input, true, true);
                }
                return;
            }
            const username = container.dataset.username;
            const active = container.classList.contains('active');
            let titleLangKey, descriptionLangKey;
            if (active) {
                titleLangKey = 'UsernameDeactivateLink';
                descriptionLangKey = botId ? 'UsernameDeactivateLinkBotMessage' : (channelId ? 'UsernameDeactivateLinkChannelMessage' : 'UsernameDeactivateLinkProfileMessage');
            }
            else {
                titleLangKey = 'UsernameActivateLink';
                descriptionLangKey = botId ? 'UsernameActivateLinkBotMessage' : (channelId ? 'UsernameActivateLinkChannelMessage' : 'UsernameActivateLinkProfileMessage');
            }
            try {
                await confirmationPopup({
                    titleLangKey,
                    descriptionLangKey,
                    button: {
                        langKey: active ? 'Hide' : 'Show'
                    }
                });
            }
            catch (err) {
                return;
            }
            const newActive = !active;
            const promise = backend.usernames.toggle({
                peerId,
                username,
                active: newActive
            });
            promise.catch((err) => {
                if (backend.model.error.kind(err) === BackendErrorKind.HANDLE_LIMIT) {
                    confirmationPopup({
                        titleLangKey: 'UsernameActivateErrorTitle',
                        descriptionLangKey: 'UsernameActivateErrorMessage',
                        button: { langKey: 'OK', isCancel: true }
                    }).catch(noop);
                }
                else {
                    console.error('turn username error', err);
                }
            });
        });
        new Sortable({
            list,
            middleware,
            onSort: (idx, newIdx) => {
                const username = _usernames.splice(idx, 1)[0];
                _usernames.splice(newIdx, 0, username);
                sortedList.updateList();
                // can't just update particular element, have to change indexes
                // sortedList.update(username.username);
                const usernames = _usernames.filter((username) => backend.model.peer.isUsernameActive(username)).map((username) => username.username);
                backend.usernames.reorder({ peerId, order: usernames });
            }
        });
        section.content.append(list);
    }
}
