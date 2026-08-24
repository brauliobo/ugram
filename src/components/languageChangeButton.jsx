var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import Button from '@components/buttonTsx';
import { GrowHeightReveal } from '@helpers/solid/animations';
import loadFonts from '@helpers/dom/loadFonts';
import I18n from '@lib/langPack';
import rootScope from '@lib/rootScope';
const KEY = 'Login.ContinueOnLanguage';
let cachedPromise;
let appliedAlready = false;
function getLang() {
    return cachedPromise || (cachedPromise = rootScope.managers.apiManager.getConfig().then((config) => __awaiter(this, void 0, void 0, function* () {
        if (config.suggested_lang_code === I18n.getLastRequestedLangCode()) {
            return undefined;
        }
        const [strings] = yield Promise.all([
            I18n.getStrings(config.suggested_lang_code, [KEY]),
            I18n.getCacheLangPackAndApply()
        ]);
        return { config, strings };
    })));
}
// Format the key with the suggested-language strings without leaving the
// app's I18n.strings map mutated — back up, swap in, format, restore.
function formatSuggestedText(strings) {
    const backup = [];
    strings.forEach((string) => {
        const backupString = I18n.strings.get(string.key);
        if (!backupString)
            return;
        backup.push(backupString);
        I18n.strings.set(string.key, string);
    });
    const text = I18n.format(KEY, true);
    backup.forEach((string) => I18n.strings.set(string.key, string));
    return text;
}
export default function LanguageChangeButton() {
    const [visible, setVisible] = createSignal(false);
    const [submitting, setSubmitting] = createSignal(false);
    const [content, setContent] = createSignal('');
    let suggestedLangCode;
    const onLanguageApply = () => setVisible(false);
    rootScope.addEventListener('language_apply', onLanguageApply, { once: true });
    onCleanup(() => rootScope.removeEventListener('language_apply', onLanguageApply));
    onMount(() => __awaiter(this, void 0, void 0, function* () {
        if (appliedAlready)
            return;
        const payload = yield getLang();
        if (!payload)
            return;
        suggestedLangCode = payload.config.suggested_lang_code;
        const text = formatSuggestedText(payload.strings);
        yield loadFonts({ text: [text] });
        setContent(text);
        setVisible(true);
    }));
    const onClick = () => {
        appliedAlready = true;
        setSubmitting(true);
        I18n.getLangPackAndApply(suggestedLangCode);
    };
    return (<GrowHeightReveal when={visible()}>
      <Button class="btn-primary btn-secondary btn-primary-transparent primary" disabled={submitting()} onClick={onClick}>
        {content()}
        <Show when={submitting()}>
          <svg xmlns="http://www.w3.org/2000/svg" class="preloader-circular" viewBox="25 25 50 50">
            <circle class="preloader-path" cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10"/>
          </svg>
        </Show>
      </Button>
    </GrowHeightReveal>);
}
