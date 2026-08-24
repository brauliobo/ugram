var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupElement from '@components/popups';
import showBirthdayPopup, { saveMyBirthday } from '@components/popups/birthday';
import showPickUserPopup from '@components/popups/pickUser';
import PopupSendGift from '@components/popups/sendGift';
import RippleElement from '@components/rippleElement';
import Row from '@components/rowTsx';
import birthdayStyles from '@components/sidebarLeft/birthdaySuggestions.module.scss';
import { PendingSuggestion, SimpleSuggestion } from '@components/sidebarLeft/pendingSuggestionItem';
import suggestionStyles from '@components/sidebarLeft/pendingSuggestion.module.scss';
import { StackedAvatarsTsx } from '@components/stackedAvatars';
import { toastNew } from '@components/toast';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import { IS_PREVIEW } from '@config/debug';
import classNames from '@helpers/string/classNames';
import { i18n } from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
import { useAppState } from '@stores/appState';
import { useIsSidebarCollapsed } from '@stores/foldersSidebar';
import { useDismissedSuggestions, usePendingSuggestions, usePromoDataLoaded } from '@stores/promo';
import { createEffect, createMemo, createResource, createSignal, onCleanup, onMount, Show } from 'solid-js';
const BIRTHDAY_CONTACTS_TODAY_SUGGESTION_KEY = 'BIRTHDAY_CONTACTS_TODAY';
const BIRTHDAY_SETUP_SUGGESTION_KEY = 'BIRTHDAY_SETUP';
// Preview-only: 1 opens the gift popup directly, 2+ opens the recipient picker.
// Leave peer ids empty to use real contacts from the current preview account.
const TEST_BIRTHDAY_CONTACTS = IS_PREVIEW && true;
const TEST_BIRTHDAY_CONTACTS_TODAY_COUNT = 1;
const TEST_BIRTHDAY_CONTACTS_INCLUDE_NEARBY = true;
const TEST_BIRTHDAY_CONTACT_PEER_IDS = [];
const EMPTY_CONTACT_BIRTHDAYS = {
    contacts: [],
    yesterday: [],
    today: [],
    tomorrow: []
};
function getTestBirthdayContact(peerId, dayOffset) {
    const date = new Date();
    date.setDate(date.getDate() + dayOffset);
    return {
        peerId,
        birthday: {
            _: 'birthday',
            day: date.getDate(),
            month: date.getMonth() + 1
        }
    };
}
function getTestContactBirthdays(state) {
    return __awaiter(this, void 0, void 0, function* () {
        const nearbyCount = TEST_BIRTHDAY_CONTACTS_INCLUDE_NEARBY ? 2 : 0;
        const requiredCount = TEST_BIRTHDAY_CONTACTS_TODAY_COUNT + nearbyCount;
        const peerIds = [...new Set(TEST_BIRTHDAY_CONTACT_PEER_IDS)];
        if (peerIds.length < requiredCount) {
            const contactPeerIds = yield rootScope.managers.appUsersManager.getContactsPeerIds('', false, 'none', Math.max(requiredCount * 4, 20));
            const candidates = [...new Set([
                    ...state.contacts.map(({ peerId }) => peerId),
                    ...contactPeerIds
                ])].slice(0, Math.max(requiredCount * 4, 20));
            const areRegularUsers = yield Promise.all(candidates.map((peerId) => (rootScope.managers.appPeersManager.isRegularUser(peerId))));
            for (let i = 0; i < candidates.length && peerIds.length < requiredCount; ++i) {
                const peerId = candidates[i];
                if (areRegularUsers[i] && !peerIds.includes(peerId))
                    peerIds.push(peerId);
            }
        }
        const today = peerIds
            .slice(0, TEST_BIRTHDAY_CONTACTS_TODAY_COUNT)
            .map((peerId) => getTestBirthdayContact(peerId, 0));
        const yesterday = TEST_BIRTHDAY_CONTACTS_INCLUDE_NEARBY && peerIds[TEST_BIRTHDAY_CONTACTS_TODAY_COUNT] ?
            [getTestBirthdayContact(peerIds[TEST_BIRTHDAY_CONTACTS_TODAY_COUNT], -1)] : [];
        const tomorrowPeerId = peerIds[TEST_BIRTHDAY_CONTACTS_TODAY_COUNT + 1];
        const tomorrow = TEST_BIRTHDAY_CONTACTS_INCLUDE_NEARBY && tomorrowPeerId ?
            [getTestBirthdayContact(tomorrowPeerId, 1)] : [];
        return {
            contacts: [...today, ...yesterday, ...tomorrow],
            yesterday,
            today,
            tomorrow
        };
    });
}
function BirthdaySetupSuggestion() {
    const emoji = () => wrapEmojiText('🎂');
    const onDismissed = () => {
        rootScope.managers.appPromoManager.dismissSuggestion(BIRTHDAY_SETUP_SUGGESTION_KEY);
    };
    const onClick = () => {
        showBirthdayPopup({
            onSave: (date) => __awaiter(this, void 0, void 0, function* () {
                if (yield saveMyBirthday(date)) {
                    rootScope.managers.appPromoManager.dismissSuggestion(BIRTHDAY_SETUP_SUGGESTION_KEY);
                    return;
                }
                return false;
            })
        });
    };
    return (<SimpleSuggestion emoji={emoji} title={i18n('Suggestion.BirthdaySetup', [emoji()])} subtitle={i18n('Suggestion.BirthdaySetup.Subtitle')} onClick={onClick} onClose={onDismissed}/>);
}
function BirthdayContactsSuggestion(props) {
    const [isSidebarCollapsed] = useIsSidebarCollapsed();
    const contacts = () => props.state.today;
    const peerIds = createMemo(() => contacts().slice(0, 3).map(({ peerId }) => peerId));
    const multipleAvatarSize = () => peerIds().length === 3 ? 26 : 30;
    const [firstName] = createResource(() => { var _a; return contacts().length === 1 ? (_a = contacts()[0]) === null || _a === void 0 ? void 0 : _a.peerId : undefined; }, (peerId) => getPeerTitle({ peerId, plainText: true, onlyFirstName: true, useManagers: true }));
    const nearbyContacts = createMemo(() => [
        ...props.state.today,
        ...props.state.yesterday,
        ...props.state.tomorrow
    ]);
    const birthdayPeerIds = createMemo(() => new Set(nearbyContacts().map(({ peerId }) => peerId)));
    const yesterdayPeerIds = createMemo(() => new Set(props.state.yesterday.map(({ peerId }) => peerId)));
    const todayPeerIds = createMemo(() => new Set(props.state.today.map(({ peerId }) => peerId)));
    const openGift = (peerId) => {
        PopupElement.createPopup(PopupSendGift, { peerId, birthday: birthdayPeerIds().has(peerId) });
    };
    const onClick = () => {
        if (contacts().length === 1) {
            openGift(contacts()[0].peerId);
            return;
        }
        showPickUserPopup({
            titleLangKey: 'SendGiftTo',
            placeholder: 'Chat.Menu.SendGift',
            selfPresence: 'SendGiftSelfCaption',
            meAsSaved: false,
            prependPeerIds: nearbyContacts().map(({ peerId }) => peerId),
            getSubtitleForElement: (peerId) => {
                const key = todayPeerIds().has(peerId) ? 'Suggestion.BirthdayContacts.Today' :
                    yesterdayPeerIds().has(peerId) ? 'Suggestion.BirthdayContacts.Yesterday' :
                        birthdayPeerIds().has(peerId) ? 'Suggestion.BirthdayContacts.Tomorrow' : undefined;
                return key ? i18n(key) : undefined;
            },
            onSelect: ([{ peerId }]) => openGift(peerId),
            filterPeerTypeBy: ['isRegularUser', 'isBroadcast']
        });
    };
    return (<Show when={isSidebarCollapsed()} fallback={<PendingSuggestion class={suggestionStyles.secondary} clickable={onClick} closable={props.onDismiss}>
          <PendingSuggestion.Title>
            {contacts().length === 1 ? (<Show when={firstName()}>{(name) => i18n('Suggestion.BirthdayContacts.Single', [name()])}</Show>) : i18n('Suggestion.BirthdayContacts.Multiple', [contacts().length])}
          </PendingSuggestion.Title>
          <PendingSuggestion.Subtitle>{i18n('Suggestion.BirthdayContacts.Subtitle')}</PendingSuggestion.Subtitle>
          <Row.Media size="abitbigger" class={birthdayStyles.media}>
            <div class={birthdayStyles.avatars}>
              <StackedAvatarsTsx peerIds={peerIds()} avatarSize={contacts().length === 1 ? 36 : multipleAvatarSize()}/>
            </div>
          </Row.Media>
        </PendingSuggestion>}>
      <RippleElement component="div" class={classNames(suggestionStyles.collapsed, birthdayStyles.collapsed, 'hover-effect')} onClick={onClick}>
        <div class={birthdayStyles.avatars}>
          <StackedAvatarsTsx peerIds={peerIds()} avatarSize={contacts().length === 1 ? 32 : multipleAvatarSize()}/>
        </div>
      </RippleElement>
    </Show>);
}
export default function createBirthdaySuggestions() {
    const [{ appConfig }] = useAppState();
    const pendingSuggestions = usePendingSuggestions();
    const dismissedSuggestions = useDismissedSuggestions();
    const promoDataLoaded = usePromoDataLoaded();
    const [contactBirthdays, setContactBirthdays] = createSignal();
    let contactBirthdaysRequest = 0;
    let midnightTimeout;
    let destroyed = false;
    const canLoadBirthdayContacts = () => TEST_BIRTHDAY_CONTACTS || !appConfig.premium_purchase_blocked;
    const canShowBirthdayContacts = () => (TEST_BIRTHDAY_CONTACTS || (canLoadBirthdayContacts() &&
        promoDataLoaded() &&
        !dismissedSuggestions().has(BIRTHDAY_CONTACTS_TODAY_SUGGESTION_KEY)));
    const loadContactBirthdays = (...args_1) => __awaiter(this, [...args_1], void 0, function* (force = false) {
        const request = ++contactBirthdaysRequest;
        try {
            const liveState = yield rootScope.managers.appPromoManager.getContactBirthdays(force)
                .catch(() => EMPTY_CONTACT_BIRTHDAYS);
            const state = TEST_BIRTHDAY_CONTACTS ? yield getTestContactBirthdays(liveState) : liveState;
            if (!destroyed && request === contactBirthdaysRequest) {
                setContactBirthdays(state);
            }
        }
        catch (err) {
            if (!destroyed && request === contactBirthdaysRequest) {
                setContactBirthdays(EMPTY_CONTACT_BIRTHDAYS);
            }
        }
    });
    const scheduleMidnightRefresh = () => {
        const now = new Date();
        const nextMidnight = new Date(now);
        nextMidnight.setHours(24, 0, 0, 0);
        midnightTimeout = window.setTimeout(() => {
            setContactBirthdays(undefined);
            scheduleMidnightRefresh();
            void Promise.all([
                rootScope.managers.appPromoManager.getPromoData(true).catch(() => { }),
                loadContactBirthdays(true)
            ]);
        }, nextMidnight.getTime() - now.getTime());
    };
    onMount(scheduleMidnightRefresh);
    onCleanup(() => {
        destroyed = true;
        ++contactBirthdaysRequest;
        window.clearTimeout(midnightTimeout);
    });
    createEffect(() => {
        if (!canLoadBirthdayContacts()) {
            ++contactBirthdaysRequest;
            setContactBirthdays(undefined);
            return;
        }
        void loadContactBirthdays();
    });
    createEffect(() => {
        var _a;
        if (canShowBirthdayContacts() && ((_a = contactBirthdays()) === null || _a === void 0 ? void 0 : _a.today.length)) {
            void rootScope.managers.appGiftsManager.getStarGiftOptions().catch(() => { });
        }
    });
    const dismissBirthdayContacts = () => {
        ++contactBirthdaysRequest;
        setContactBirthdays(undefined);
        if (!TEST_BIRTHDAY_CONTACTS) {
            rootScope.managers.appPromoManager.dismissSuggestion(BIRTHDAY_CONTACTS_TODAY_SUGGESTION_KEY);
        }
        toastNew({ langPackKey: 'Suggestion.BirthdayContacts.Dismissed' });
    };
    const ContactsSuggestion = () => (<Show when={contactBirthdays()}>
      {(state) => <BirthdayContactsSuggestion state={state()} onDismiss={dismissBirthdayContacts}/>}
    </Show>);
    const contacts = {
        available: () => { var _a; return canShowBirthdayContacts() && !!((_a = contactBirthdays()) === null || _a === void 0 ? void 0 : _a.today.length); },
        component: ContactsSuggestion
    };
    const setup = {
        available: () => pendingSuggestions().has(BIRTHDAY_SETUP_SUGGESTION_KEY),
        component: BirthdaySetupSuggestion
    };
    return {
        contacts,
        setup
    };
}
