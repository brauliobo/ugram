import { IS_BETA, MOUNT_CLASS_TO } from '@config/debug';
import App from '@config/app';
import rootScope from '@lib/rootScope';
import { IS_MOBILE } from '@environment/userAgent';
import deepEqual from '@helpers/object/deepEqual';
import safeAssign from '@helpers/object/safeAssign';
import capitalizeFirstLetter from '@helpers/string/capitalizeFirstLetter';
import matchUrlProtocol from '@lib/richTextProcessor/matchUrlProtocol';
import wrapUrl from '@lib/richTextProcessor/wrapUrl';
import { setDirection } from '@helpers/dom/setInnerHTML';
import setBlankToAnchor from '@lib/richTextProcessor/setBlankToAnchor';
import commonStateStorage from '@lib/commonStateStorage';
import Icon from '@components/icon';
import Icons from '@/icons';
import { createLanguageRuntime } from '@lib/languageRuntime';
export const langPack = {
    'messageActionChatCreate': 'ActionCreateGroup',
    'messageActionChatCreateYou': 'ActionYouCreateGroup',
    'messageActionChatEditTitle': 'ActionChangedTitle',
    'messageActionChatEditPhoto': 'ActionChangedPhoto',
    'messageActionChatEditVideo': 'ActionChangedVideo',
    'messageActionChatDeletePhoto': 'ActionRemovedPhoto',
    'messageActionChatReturn': 'ActionAddUserSelf',
    'messageActionChatReturnYou': 'ActionAddUserSelfYou',
    'messageActionChatJoined': 'ActionAddUserSelfMega',
    'messageActionChatJoinedYou': 'ChannelMegaJoined',
    'messageActionChatAddUser': 'ActionAddUser',
    'messageActionChatAddUsers': 'ActionAddUser',
    'messageActionChatLeave': 'ActionLeftUser',
    'messageActionChatLeaveYou': 'YouLeft',
    'messageActionChatDeleteUser': 'ActionKickUser',
    'messageActionChatJoinedByLink': 'ActionInviteUser',
    'messageActionPinMessage': 'Chat.Service.Group.UpdatedPinnedMessage',
    'messageActionContactSignUp': 'Chat.Service.PeerJoinedTelegram',
    'messageActionChannelCreate': 'ActionCreateChannel',
    'messageActionChannelEditTitle': 'Chat.Service.Channel.UpdatedTitle',
    'messageActionChannelEditPhoto': 'Chat.Service.Channel.UpdatedPhoto',
    'messageActionChannelEditVideo': 'Chat.Service.Channel.UpdatedVideo',
    'messageActionChannelDeletePhoto': 'Chat.Service.Channel.RemovedPhoto',
    'messageActionHistoryClear': 'HistoryCleared',
    'messageActionDiscussionStarted': 'DiscussionStarted',
    'messageActionChannelJoined': 'ChannelJoined',
    'messageActionChannelMigrateFrom': 'ActionMigrateFromGroup',
    'messageActionPhoneCall.video_in_ok': 'ChatList.Service.VideoCall.incoming',
    'messageActionPhoneCall.video_out_ok': 'ChatList.Service.VideoCall.outgoing',
    'messageActionPhoneCall.video_missed': 'ChatList.Service.VideoCall.Missed',
    'messageActionPhoneCall.video_cancelled': 'ChatList.Service.VideoCall.Cancelled',
    'messageActionPhoneCall.in_ok': 'ChatList.Service.Call.incoming',
    'messageActionPhoneCall.out_ok': 'ChatList.Service.Call.outgoing',
    'messageActionPhoneCall.missed': 'ChatList.Service.Call.Missed',
    'messageActionPhoneCall.cancelled': 'ChatList.Service.Call.Cancelled',
    'messageActionGroupCall.started': 'Chat.Service.VoiceChatStarted.Channel',
    'messageActionGroupCall.started_by': 'Chat.Service.VoiceChatStarted',
    'messageActionGroupCall.started_byYou': 'Chat.Service.VoiceChatStartedYou',
    'messageActionGroupCall.ended': 'Chat.Service.VoiceChatFinished.Channel',
    'messageActionGroupCall.ended_by': 'Chat.Service.VoiceChatFinished',
    'messageActionGroupCall.ended_byYou': 'Chat.Service.VoiceChatFinishedYou',
    'messageActionBotAllowed': 'Chat.Service.BotPermissionAllowed'
};
export const UNSUPPORTED_LANG_PACK_KEY = IS_MOBILE ? 'Message.Unsupported.Mobile' : 'Message.Unsupported.Desktop';
const TEST_LOCAL = IS_BETA && true;
var I18n;
(function (I18n) {
    I18n.strings = new Map();
    I18n.countriesList = [];
    let pluralRules;
    let cacheLangPackPromise;
    let localFallbackStringsPromise;
    let localFallbackStrings;
    let lastRequestedLangCode;
    let lastRequestedNormalizedLangCode;
    let lastAppliedLangCode;
    let timeFormat;
    let isRTL = false;
    function getLastRequestedLangCode() { return lastRequestedLangCode; }
    I18n.getLastRequestedLangCode = getLastRequestedLangCode;
    function getLastRequestedNormalizedLangCode() { return lastRequestedNormalizedLangCode; }
    I18n.getLastRequestedNormalizedLangCode = getLastRequestedNormalizedLangCode;
    function getLastAppliedLangCode() { return lastAppliedLangCode; }
    I18n.getLastAppliedLangCode = getLastAppliedLangCode;
    function getTimeFormat() { return timeFormat; }
    I18n.getTimeFormat = getTimeFormat;
    function getIsRTL() { return isRTL; }
    I18n.getIsRTL = getIsRTL;
    I18n.langCodeNormalized = () => lastRequestedNormalizedLangCode;
    const languageRuntime = createLanguageRuntime({
        getSnapshot: () => ({
            languageCode: lastRequestedLangCode,
            normalizedLanguageCode: lastRequestedNormalizedLangCode,
            appliedLanguageCode: lastAppliedLangCode,
            isRTL
        }),
        subscribeEvent: (name, listener) => {
            rootScope.addEventListener(name, listener);
            return () => rootScope.removeEventListener(name, listener);
        }
    });
    I18n.getSnapshot = languageRuntime.getSnapshot;
    I18n.subscribe = languageRuntime.subscribe;
    function setRTL(rtl) {
        isRTL = rtl;
    }
    I18n.setRTL = setRTL;
    function setLangCode(langCode) {
        lastRequestedLangCode = langCode;
        lastRequestedNormalizedLangCode = langCode.split('-')[0];
    }
    function getCacheLangPack(dontLoadLocal) {
        return Promise.all([
            commonStateStorage.get('langPack').then((langPack) => langPack || (dontLoadLocal ? undefined : loadLocalLangPack())),
            I18n.polyfillPromise
        ]).then(([langPack]) => langPack);
    }
    I18n.getCacheLangPack = getCacheLangPack;
    function loadLocalFallbackStrings() {
        if(localFallbackStrings) {
            return Promise.resolve(localFallbackStrings);
        }
        return localFallbackStringsPromise || (localFallbackStringsPromise = Promise.all([
            import('../lang'),
            import('../langSign')
        ]).then(([lang, langSign]) => {
            const strings = [];
            formatLocalStrings(lang.default, strings);
            formatLocalStrings(langSign.default, strings);
            localFallbackStrings = strings;
            return strings;
        }));
    }
    I18n.loadLocalFallbackStrings = loadLocalFallbackStrings;
    function getCacheLangPackAndApply() {
        return cacheLangPackPromise || (cacheLangPackPromise = Promise.all([
            getCacheLangPack(true),
            loadLocalFallbackStrings()
        ]).then(async([langPack]) => {
            if (!langPack) {
                langPack = await loadLocalLangPack();
                langPack = await saveLangPack(langPack, false);
            }
            setLangCode(langPack.lang_code);
            applyLangPack(langPack);
            return langPack;
        }).finally(() => {
            cacheLangPackPromise = undefined;
        }));
    }
    I18n.getCacheLangPackAndApply = getCacheLangPackAndApply;
    function updateAmPm() {
        if (timeFormat === 'h12') {
            try {
                const dateTimeFormat = getDateTimeFormat({ hour: 'numeric', minute: 'numeric', hour12: true });
                const date = new Date();
                date.setHours(0);
                const amText = dateTimeFormat.format(date);
                I18n.amPmCache.am = amText.split(/\s/)[1];
                date.setHours(12);
                const pmText = dateTimeFormat.format(date);
                I18n.amPmCache.pm = pmText.split(/\s/)[1];
            }
            catch (err) {
                console.error('cannot get am/pm', err);
                I18n.amPmCache.am = 'AM';
                I18n.amPmCache.pm = 'PM';
            }
        }
    }
    function setTimeFormat(format, haveToUpdate = !!timeFormat && timeFormat !== format) {
        timeFormat = format;
        updateAmPm();
        if (haveToUpdate) {
            cachedDateTimeFormats.clear();
            const elements = Array.from(document.querySelectorAll(`.i18n`));
            elements.forEach((element) => {
                const instance = I18n.weakMap.get(element);
                if (instance instanceof IntlDateElement) {
                    instance.update();
                }
            });
        }
    }
    I18n.setTimeFormat = setTimeFormat;
    function loadLocalLangPack() {
        const defaultCode = App.langPackCode;
        return Promise.all([
            loadLocalFallbackStrings(),
            import('../countries')
        ]).then(([strings, countries]) => {
            const langPack = {
                _: 'langPackDifference',
                from_version: 0,
                lang_code: defaultCode,
                strings: strings.slice(),
                version: App.langPackVersion,
                countries: countries.default,
                localVersion: App.langPackLocalVersion
            };
            return langPack;
        });
    }
    I18n.loadLocalLangPack = loadLocalLangPack;
    function loadLangPack(langCode, web, ignoreCache) {
        web = true;
        const managers = rootScope.managers;
        return Promise.all([
            managers.appLangPackManager.getLangPack(langCode, web ? 'web' : App.langPack, ignoreCache),
            !web && managers.appLangPackManager.getLangPack(langCode, 'android', ignoreCache),
            import('../lang'),
            import('../langSign'),
            managers.appLangPackManager.getCountriesList(langCode, ignoreCache),
            I18n.polyfillPromise
        ]);
    }
    I18n.loadLangPack = loadLangPack;
    function getStrings(langCode, strings) {
        return rootScope.managers.appLangPackManager.getStrings(langCode, strings);
    }
    I18n.getStrings = getStrings;
    function formatLocalStrings(strings, pushTo = []) {
        for (const i in strings) {
            // @ts-ignore
            const v = strings[i];
            if (typeof (v) === 'string') {
                pushTo.push({
                    _: 'langPackString',
                    key: i,
                    value: v
                });
            }
            else {
                pushTo.push(Object.assign({ _: 'langPackStringPluralized', key: i }, v));
            }
        }
        return pushTo;
    }
    I18n.formatLocalStrings = formatLocalStrings;
    function getLangPackAndApply(langCode, web, ignoreCache) {
        setLangCode(langCode);
        return loadLangPack(langCode, web, ignoreCache).then(([langPack1, langPack2, localLangPack1, localLangPack2, countries, _]) => {
            let strings = [];
            const pushLocal = () => [localLangPack1, localLangPack2].forEach((l) => {
                formatLocalStrings(l.default, strings);
            });
            if (!TEST_LOCAL)
                pushLocal();
            strings = strings.concat(...[langPack1.strings, langPack2.strings].filter(Boolean));
            if (TEST_LOCAL)
                pushLocal();
            langPack1.strings = strings;
            langPack1.countries = countries;
            langPack1.localVersion = App.langPackLocalVersion;
            return saveLangPack(langPack1, true);
        });
    }
    I18n.getLangPackAndApply = getLangPackAndApply;
    function saveLangPack(langPack, apply) {
        langPack.version || (langPack.version = App.langPackVersion);
        if (!apply)
            return langPack;
        return commonStateStorage.set({ langPack }).then(() => {
            applyLangPack(langPack);
            return langPack;
        });
    }
    I18n.saveLangPack = saveLangPack;
    I18n.polyfillPromise = (function checkIfPolyfillNeeded() {
        if (typeof (Intl) !== 'undefined' && typeof (Intl.PluralRules) !== 'undefined' /*  && false */) {
            return Promise.resolve();
        }
        else {
            return import('./pluralPolyfill').then((_Intl) => {
                window.Intl = Object.assign(typeof (Intl) !== 'undefined' ? Intl : {}, _Intl.default);
            });
        }
    })();
    function applyLangPack(langPack) {
        const currentLangCode = lastRequestedLangCode;
        if (langPack.lang_code !== currentLangCode) {
            return;
        }
        try {
            pluralRules = new Intl.PluralRules(lastRequestedNormalizedLangCode);
        }
        catch (err) {
            console.error('pluralRules error', err);
            pluralRules = new Intl.PluralRules(lastRequestedNormalizedLangCode.split('-', 1)[0]);
        }
        try {
            pluralRules = new Intl.PluralRules(langPack.lang_code);
        }
        catch (err) {
            console.error('pluralRules error', err);
            pluralRules = new Intl.PluralRules(langPack.lang_code.split('-', 1)[0]);
        }
        I18n.strings.clear();
        if (localFallbackStrings) {
            for (const string of localFallbackStrings) {
                I18n.strings.set(string.key, string);
            }
        }
        for (const string of langPack.strings) {
            I18n.strings.set(string.key, string);
        }
        if (langPack.countries) {
            I18n.countriesList.length = 0;
            I18n.countriesList.push(...langPack.countries.countries);
            langPack.countries.countries.forEach((country) => {
                if (country.name) {
                    const langPackKey = country.default_name;
                    I18n.strings.set(langPackKey, {
                        _: 'langPackString',
                        key: langPackKey,
                        value: country.name
                    });
                }
            });
        }
        if (lastAppliedLangCode !== currentLangCode) {
            if (lastAppliedLangCode && rootScope.myId) {
                rootScope.managers.appReactionsManager.resetAvailableReactions();
                rootScope.managers.appUsersManager.indexMyself();
                rootScope.managers.dialogsStorage.indexMyDialog();
            }
            lastAppliedLangCode = currentLangCode;
            cachedDateTimeFormats.clear();
            updateAmPm();
            rootScope.dispatchEvent('language_change', currentLangCode);
        }
        const elements = Array.from(document.querySelectorAll(`.i18n`));
        elements.forEach((element) => {
            const instance = I18n.weakMap.get(element);
            if (instance) {
                instance.update();
            }
        });
        rootScope.dispatchEventSingle('language_apply');
    }
    I18n.applyLangPack = applyLangPack;
    function pushNextArgument(out, args, indexHolder, i) {
        const arg = args[i === undefined ? indexHolder.i++ : i];
        if (Array.isArray(arg)) {
            out.push(...arg);
        }
        else {
            out.push(arg);
        }
    }
    const IconMap = {
        '>': 'next',
        '<': 'previous'
        // '⭐️': currencyStarIcon as () => HTMLElement
    };
    const plainTextIconMap = new Map([
        [String.fromCharCode(parseInt(Icons.next, 16)), '›'],
        [String.fromCharCode(parseInt(Icons.previous, 16)), '‹']
    ]);
    const iconsNoWhitespace = '><';
    const iconsKeys = Object.keys(IconMap);
    function superFormatter(input, args, indexHolder) {
        if (!indexHolder) { // set starting index for arguments without order
            indexHolder = { i: 0 };
            const indexes = input.match(/(%|un)\d+/g);
            if (indexes === null || indexes === void 0 ? void 0 : indexes.length) {
                indexHolder.i = Math.max(...indexes.map((str) => +str.replace(/\D/g, '')));
            }
        }
        const out = [];
        const regExp = new RegExp(`(\\*\\*|__)(.+?)\\1|(\\n)|(\\[.+?\\]\\(.*?\\))|(?:^|\\s)(${iconsKeys.join('|')})(?:$|\\s)|un\\d|%\\d\\$.|%\\S`, 'g');
        let lastIndex = 0;
        input.replace(regExp, (match, p1, p2, p3, p4, p5, offset, string) => {
            // console.table({match, p1, p2, offset, string});
            if (offset > lastIndex) {
                out.push(string.slice(lastIndex, offset));
            }
            if (p1) {
                // offset += p1.length;
                let element;
                switch (p1) {
                    case '**': {
                        element = document.createElement('b');
                        break;
                    }
                    case '__': {
                        element = document.createElement('i');
                        break;
                    }
                }
                element.append(...superFormatter(p2, args, indexHolder));
                out.push(element);
            }
            else if (p3) {
                out.push(document.createElement('br'));
            }
            else if (p4) {
                const idx = p4.lastIndexOf(']');
                const text = p4.slice(1, idx);
                const url = p4.slice(idx + 2, p4.length - 1);
                let a;
                if (url && matchUrlProtocol(url)) {
                    a = document.createElement('a');
                    const wrappedUrl = wrapUrl(url);
                    a.href = wrappedUrl.url;
                    if (wrappedUrl.onclick)
                        a.setAttribute('onclick', wrappedUrl.onclick + '(this)');
                    setBlankToAnchor(a);
                }
                else {
                    a = args[indexHolder.i++];
                    if (a instanceof DocumentFragment) { // right after wrapRichText
                        a = a.firstChild;
                    }
                    if (typeof (a) !== 'string') {
                        a.textContent = ''; // reset content
                    }
                }
                const formatted = superFormatter(text, args, indexHolder);
                if (typeof (a) === 'string') {
                    out.push(...formatted);
                }
                else {
                    a.append(...formatted);
                    out.push(a);
                }
            }
            else if (p5) {
                const noWhitespace = iconsNoWhitespace.includes(p5);
                if (!noWhitespace && !match.startsWith(p5))
                    out.push(match[0]);
                const className = 'inline-icon';
                const i = IconMap[p5];
                if (typeof (i) === 'function') {
                    const element = i();
                    element.classList.add(className);
                    out.push(element);
                }
                else {
                    out.push(Icon(i, className));
                }
                if (!noWhitespace && match.startsWith(p5))
                    out.push(match[match.length - 1]);
            }
            else if (args) {
                const index = match.replace(/\D/g, '');
                pushNextArgument(out, args, indexHolder, !index || Number.isNaN(+index) ? undefined : Math.min(args.length - 1, +index - 1));
            }
            lastIndex = offset + match.length;
            return '';
        });
        if (lastIndex !== input.length) {
            out.push(input.slice(lastIndex));
        }
        return out;
    }
    I18n.superFormatter = superFormatter;
    function formatPlainTextItem(item) {
        if (item instanceof HTMLBRElement)
            return '\n';
        const text = item instanceof Node ? item.textContent : item;
        if (typeof (text) !== 'string')
            return text;
        return Array.from(plainTextIconMap.entries()).reduce((value, [icon, replacement]) => value.replaceAll(icon, replacement), text);
    }
    function format(key, plain, args) {
        const str = I18n.strings.get(key);
        let input;
        if (str) {
            if (str._ === 'langPackStringPluralized' && (args === null || args === void 0 ? void 0 : args.length)) {
                let v = args[0];
                if (typeof (v) === 'string')
                    v = +v.replace(/\D/g, '');
                const s = pluralRules.select(v);
                // @ts-ignore
                input = str[s + '_value'] || str['other_value'];
            }
            else if (str._ === 'langPackString') {
                input = str.value;
            }
            else {
                // input = '[' + key + ']';
                input = key;
            }
        }
        else {
            // input = '[' + key + ']';
            input = key;
        }
        const result = superFormatter(input, args);
        if (plain) { // * let's try a hack now... (don't want to replace []() entity)
            return result.map(formatPlainTextItem).join('');
        }
        else {
            return result;
        }
        /* if(plain) {
          if(args?.length) {
            const regExp = /un\d|%\d\$.|%./g;
            let i = 0;
            input = input.replace(regExp, (match, offset, string) => {
              return '' + args[i++];
            });
          }
    
          return input;
        } else {
          return superFormatter(input, args);
        } */
    }
    I18n.format = format;
    I18n.weakMap = new WeakMap();
    class IntlElementBase {
        constructor(options) {
            this.element = (options === null || options === void 0 ? void 0 : options.element) || document.createElement('span');
            this.element.classList.add('i18n');
            this.property = options === null || options === void 0 ? void 0 : options.property;
            I18n.weakMap.set(this.element, this);
        }
    }
    class IntlElement extends IntlElementBase {
        constructor(options = {}) {
            var _a;
            super(Object.assign(Object.assign({}, options), { property: (_a = options.property) !== null && _a !== void 0 ? _a : 'innerHTML' }));
            if (options === null || options === void 0 ? void 0 : options.key) {
                this.update(options);
            }
        }
        update(options) {
            var _a;
            safeAssign(this, options);
            if (!this.key) {
                this.element.replaceChildren();
                return;
            }
            if (this.property === 'innerHTML') {
                this.element.replaceChildren(...format(this.key, false, this.args));
                if ((_a = this.args) === null || _a === void 0 ? void 0 : _a.length) {
                    this.element.normalize();
                }
            }
            else {
                // @ts-ignore
                const v = this.element[this.property];
                const formatted = format(this.key, true, this.args);
                // * hasOwnProperty won't work here
                if (v === undefined)
                    this.element.dataset[this.property] = formatted;
                else
                    this.element[this.property] = formatted;
            }
        }
        compareAndUpdateBool(options) {
            if (this.key === options.key && deepEqual(this.args, options.args)) {
                return false;
            }
            this.update(options);
            return true;
        }
        compareAndUpdate(options) {
            if (this.key === options.key && deepEqual(this.args, options.args)) {
                return;
            }
            return this.update(options);
        }
    }
    I18n.IntlElement = IntlElement;
    const cachedDateTimeFormats = new Map();
    function getDateTimeFormat(options = {}) {
        const json = JSON.stringify(options);
        let dateTimeFormat = cachedDateTimeFormats.get(json);
        if (!dateTimeFormat) {
            const lang = lastRequestedNormalizedLangCode || 'en';
            const hourCycle = timeFormat === '12h' ? 'h12' : 'h23';
            dateTimeFormat = new Intl.DateTimeFormat(`${lang}-u-hc-${hourCycle}`, options);
            cachedDateTimeFormats.set(json, dateTimeFormat);
        }
        return dateTimeFormat;
    }
    I18n.getDateTimeFormat = getDateTimeFormat;
    I18n.amPmCache = { am: 'AM', pm: 'PM' };
    class IntlDateElement extends IntlElementBase {
        constructor(options) {
            var _a;
            super(Object.assign(Object.assign({}, options), { property: (_a = options.property) !== null && _a !== void 0 ? _a : 'textContent' }));
            setDirection(this.element);
            if (options === null || options === void 0 ? void 0 : options.date) {
                this.update(options);
            }
        }
        update(options) {
            safeAssign(this, options);
            let text;
            if (this.options.hour && this.options.minute && Object.keys(this.options).length === 2 /*  && false */) {
                const hours = this.date.getHours();
                text = ('0' + (timeFormat === 'h12' ? (hours % 12) || 12 : hours)).slice(-2) + ':' + ('0' + this.date.getMinutes()).slice(-2);
                // if(this.options.second) {
                //   text += ':' + ('0' + this.date.getSeconds()).slice(-2);
                // }
                if (timeFormat === 'h12') {
                    text += ' ' + (hours < 12 ? I18n.amPmCache.am : I18n.amPmCache.pm);
                }
            }
            else {
                // * https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Locale/hourCycle#adding_an_hour_cycle_via_the_locale_string
                const dateTimeFormat = getDateTimeFormat(this.options);
                text = capitalizeFirstLetter(dateTimeFormat.format(this.date));
            }
            this.element[this.property] = text;
        }
    }
    I18n.IntlDateElement = IntlDateElement;
    function i18n(key, args) {
        return new IntlElement({ key, args }).element;
    }
    I18n.i18n = i18n;
    function i18n_(options) {
        return new IntlElement(options).element;
    }
    I18n.i18n_ = i18n_;
    function _i18n(element, key, args, property) {
        return new IntlElement({ element, key, args, property }).element;
    }
    I18n._i18n = _i18n;
})(I18n || (I18n = {}));
export { I18n };
export default I18n;
const i18n = I18n.i18n;
export { i18n };
const i18n_ = I18n.i18n_;
export { i18n_ };
const _i18n = I18n._i18n;
export { _i18n };
export function joinElementsWith(elements, joiner) {
    const arr = elements.slice(0, 1);
    for (let i = 1; i < elements.length; ++i) {
        const isLast = (elements.length - 1) === i;
        arr.push(typeof (joiner) === 'function' ? joiner(isLast) : joiner);
        arr.push(elements[i]);
    }
    return arr;
}
export function join(elements, useLast = true, plain) {
    const joined = joinElementsWith(elements, (isLast) => {
        const langPackKey = isLast && useLast ? 'AutoDownloadSettings.LastDelimeter' : 'AutoDownloadSettings.Delimeter';
        return plain ? I18n.format(langPackKey, true) : i18n(langPackKey);
    });
    return plain ? joined.join('') : joined;
}
export async function handleUpdateLangPack(update) {
    const { difference } = update;
    // Check if this update is for the current language
    if (difference.lang_code !== I18n.getLastRequestedLangCode()) {
        return;
    }
    // Get current langPack from storage
    const storedLangPack = await I18n.getCacheLangPack();
    if ((storedLangPack === null || storedLangPack === void 0 ? void 0 : storedLangPack.lang_code) !== difference.lang_code || storedLangPack.lang_code !== I18n.getLastRequestedLangCode()) {
        return;
    }
    if (storedLangPack.version !== difference.from_version) {
        handleUpdateLangPackTooLong(difference);
        return;
    }
    // Apply updates to langPack
    if (difference.strings) {
        const storedStrings = storedLangPack.strings || (storedLangPack.strings = []);
        for (const string of difference.strings) {
            const existingIndex = storedStrings.findIndex((s) => s.key === string.key);
            if (existingIndex !== -1) {
                storedStrings[existingIndex] = string;
            }
            else {
                storedStrings.push(string);
            }
        }
    }
    // if(difference.countries) {
    //   const storedCountries = storedLangPack.countries ||= {_: 'help.countriesList', countries: [], hash: 0};
    //   for(const country of difference.countries.countries) {
    //     const existingIndex = storedCountries.countries.findIndex((c) => c.default_name === country.default_name);
    //     if(existingIndex !== -1) {
    //       storedCountries.countries[existingIndex] = country;
    //     } else {
    //       storedCountries.countries.push(country);
    //     }
    //   }
    //   // Update hash if provided
    //   if(difference.countries.hash) {
    //     storedCountries.hash = difference.countries.hash;
    //   }
    // }
    // Update version
    storedLangPack.version = difference.version;
    storedLangPack.from_version = difference.from_version;
    // Save updated langPack and apply it
    await I18n.saveLangPack(storedLangPack, true);
}
export function handleUpdateLangPackTooLong(update) {
    const { lang_code } = update;
    // Check if this update is for the current language
    if (lang_code !== I18n.getLastRequestedLangCode()) {
        return;
    }
    // I18n.getLangPack(lang_code, undefined, true);
    checkLangPackForUpdates();
}
export function handleStateCleared() {
    handleUpdateLangPackTooLong({ lang_code: I18n.getLastRequestedLangCode() });
}
export async function checkLangPackForUpdates() {
    const storedLangPack = await I18n.getCacheLangPack();
    const difference = await rootScope.managers.appLangPackManager.getDifference(storedLangPack.lang_code, storedLangPack.version);
    if (difference.version > storedLangPack.version) {
        return handleUpdateLangPack({ difference });
    }
}
// Listen for events from rootScope to handle server updates
rootScope.addEventListener('langpack_update', handleUpdateLangPack);
rootScope.addEventListener('langpack_update_too_long', handleUpdateLangPackTooLong);
rootScope.addEventListener('state_cleared', handleStateCleared);
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.I18n = I18n);
