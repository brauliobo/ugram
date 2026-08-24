var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import ScrollableLoader from '@helpers/scrollableLoader';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import findUpTag from '@helpers/dom/findUpTag';
import replaceContent from '@helpers/dom/replaceContent';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import { ChatPermissions } from '@components/sidebarRight/tabs/groupPermissions/sharedPermissions';
import RangeStepsSelector from '@components/rangeStepsSelector';
import appDialogsManager, { DIALOG_LIST_ELEMENT_TAG } from '@lib/appDialogsManager';
import Row from '@components/row';
import showPickUserPopup from '@components/popups/pickUser';
import rootScope from '@lib/rootScope';
import { i18n, join } from '@lib/langPack';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import showConvertToGigagroupPopup from '@components/popups/convertToGigagroup';
function createPermissionsBridge(tab, managers, options) {
    const permissions = new ChatPermissions({
        chatId: options.chatId,
        listenerSetter: tab.listenerSetter,
        appendTo: options.appendTo,
        forChat: true,
        onSomethingChanged: options.onChange
    }, managers);
    return {
        fields: permissions.fields.map((field) => ({
            flags: field.flags,
            exceptionText: field.exceptionText
        })),
        takeOut: () => permissions.takeOut(),
        dispose: () => undefined
    };
}
function createRangeBridge(tab, options) {
    var _a;
    let enabled = options.initialValue !== undefined || !options.allowDisable;
    let currentValue = (_a = options.initialValue) !== null && _a !== void 0 ? _a : options.values[0];
    const selector = new RangeStepsSelector({
        middleware: tab.middleware,
        generateStep: (value) => [value.toString(), value],
        onValue: (value) => {
            currentValue = value;
            options.onValue(enabled ? value : undefined);
        }
    });
    selector.setSteps(selector.generateSteps(options.values), Math.max(0, options.values.indexOf(currentValue)));
    options.appendTo.append(selector.container);
    return {
        getValue: () => enabled ? currentValue : undefined,
        setEnabled(nextEnabled) {
            enabled = nextEnabled;
            options.onValue(enabled ? currentValue : undefined);
        },
        dispose: () => selector.removeListeners()
    };
}
function createExceptionsBridge(tab, managers, options) {
    let chatId = options.chatId;
    const list = appDialogsManager.createChatList({ new: true });
    let exceptionsCount = 0;
    let loader;
    const participants = new Map();
    const setLength = () => {
        replaceContent(addRow.subtitle, i18n(exceptionsCount ? 'Permissions.ExceptionsCount' : 'Permissions.NoExceptions', [exceptionsCount]));
    };
    const setSubtitle = (dom, participant) => __awaiter(this, void 0, void 0, function* () {
        const defaultChat = yield managers.appChatsManager.getChat(chatId);
        const cantWhat = options.fields().flatMap((field) => {
            const flag = field.flags[0];
            return participant.banned_rights.pFlags[flag] && !defaultChat.default_banned_rights.pFlags[flag] ?
                [field.exceptionText] : [];
        });
        if (cantWhat.length) {
            dom.lastMessageSpan.replaceChildren(...join(cantWhat.map((key) => i18n(key)), false));
            dom.lastMessageSpan.classList.remove('hide');
        }
        else {
            dom.lastMessageSpan.replaceChildren(i18n('UserRestrictionsBy', [
                yield wrapPeerTitle({ peerId: participant.kicked_by.toPeerId(false) })
            ]));
            dom.lastMessageSpan.classList.remove('hide');
        }
    });
    const add = (participant, append) => {
        const peerId = getPeerId(participant.peer);
        const dialogElement = appDialogsManager.addDialogNew({
            peerId,
            container: list,
            rippleEnabled: true,
            avatarSize: 'abitbigger',
            append,
            wrapOptions: { middleware: tab.middleware }
        });
        participants.set(peerId, participant);
        dialogElement.dom.listEl.dialogElement = dialogElement;
        void setSubtitle(dialogElement.dom, participant);
    };
    const load = () => {
        loader = new ScrollableLoader({
            scrollable: tab.scrollable,
            getPromise: () => managers.appProfileManager.getChannelParticipants({
                id: chatId,
                filter: { _: 'channelParticipantsBanned', q: '' },
                limit: 50,
                offset: list.childElementCount
            }).then((result) => {
                result.participants.forEach((participant) => add(participant, true));
                exceptionsCount = result.count;
                setLength();
                return result.participants.length < 50 || result.count === list.childElementCount;
            })
        });
        return loader.load();
    };
    const addRow = new Row({
        titleLangKey: 'ChannelAddException',
        subtitleLangKey: 'Loading',
        icon: 'adduser',
        clickable: () => showPickUserPopup({
            titleLangKey: 'Exceptions',
            peerType: ['channelParticipants'],
            placeholder: 'ExceptionModal.Search.Placeholder',
            peerId: -chatId,
            exceptSelf: true,
            onSelect: (chosen) => {
                setTimeout(() => options.onOpen(chosen[0].peerId), 0);
            }
        }),
        listenerSetter: tab.listenerSetter
    });
    options.addTo.append(addRow.container);
    options.listTo.append(list);
    setLength();
    attachClickEvent(list, (event) => {
        const target = findUpTag(event.target, DIALOG_LIST_ELEMENT_TAG);
        if (!target)
            return;
        options.onOpen(target.dataset.peerId.toPeerId());
    }, { listenerSetter: tab.listenerSetter });
    tab.listenerSetter.add(rootScope)('chat_participant', (update) => {
        var _a;
        const newParticipant = update.new_participant;
        const previousParticipant = update.prev_participant;
        const peerId = update.user_id.toPeerId(false);
        const needAdd = (newParticipant === null || newParticipant === void 0 ? void 0 : newParticipant._) === 'channelParticipantBanned' &&
            !newParticipant.banned_rights.pFlags.view_messages;
        if (newParticipant)
            participants.set(peerId, newParticipant);
        else
            participants.delete(peerId);
        const listItem = list.querySelector(`[data-peer-id="${peerId}"]`);
        if (needAdd) {
            if (!listItem)
                add(newParticipant, false);
            else
                void setSubtitle(listItem.dialogElement.dom, newParticipant);
            if ((previousParticipant === null || previousParticipant === void 0 ? void 0 : previousParticipant._) !== 'channelParticipantBanned')
                exceptionsCount++;
        }
        else {
            (_a = listItem === null || listItem === void 0 ? void 0 : listItem.dialogElement) === null || _a === void 0 ? void 0 : _a.remove();
            if ((previousParticipant === null || previousParticipant === void 0 ? void 0 : previousParticipant._) === 'channelParticipantBanned')
                exceptionsCount--;
        }
        setLength();
    });
    void Promise.resolve(tab.managers.appChatsManager.isChannel(chatId)).then((isChannel) => {
        if (isChannel)
            void load();
    });
    return {
        setChatId(nextChatId) {
            chatId = nextChatId;
            void Promise.resolve(tab.managers.appChatsManager.isChannel(chatId)).then((isChannel) => {
                if (isChannel)
                    void load();
            });
        },
        dispose: () => {
            loader = undefined;
            list.remove();
            addRow.container.remove();
        }
    };
}
export function createGroupPermissionsBridges(tab, managers) {
    return {
        createPermissions: (options) => createPermissionsBridge(tab, tab.managers, options),
        createRange: (options) => createRangeBridge(tab, options),
        createExceptions: (options) => createExceptionsBridge(tab, managers, options),
        subscribeToMigration: (listener) => {
            tab.listenerSetter.add(rootScope)('dialog_migrate', ({ migrateFrom, migrateTo }) => {
                listener(migrateFrom, migrateTo);
            });
            return () => undefined;
        },
        handleChannelsTooMuch: (callback) => import('@components/popups/channelsTooMuch')
            .then(({ handleChannelsTooMuch }) => handleChannelsTooMuch(callback)),
        convertToGigagroup: (chatId) => showConvertToGigagroupPopup(chatId)
    };
}
