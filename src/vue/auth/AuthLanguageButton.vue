<script setup>var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {onMounted, onUnmounted, ref} from 'vue';
import I18n from '@lib/langPack';
import loadFonts from '@helpers/dom/loadFonts';
import {createManagerAccess} from '@/vue/adapters/managers';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createI18nAdapter} from '@/vue/adapters/i18n';
const LANGUAGE_KEY = 'Login.ContinueOnLanguage';
let appliedAlready = false;
const managerAccess = createManagerAccess();
const accountManager = managerAccess.get('appAccountManager');
const langPackManager = managerAccess.get('appLangPackManager');
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const visible = ref(false);
const submitting = ref(false);
const text = ref('');
let suggestedLanguageCode;
let disposed = false;
function formatSuggestedText(strings) {
    const backup = [];
    strings.forEach((string) => {
        const backupString = I18n.strings.get(string.key);
        if(!backupString)
            return;
        backup.push(backupString);
        I18n.strings.set(string.key, string);
    });
    const formatted = I18n.format(LANGUAGE_KEY, true);
    backup.forEach((string) => I18n.strings.set(string.key, string));
    return formatted;
}
function loadSuggestedLanguage() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            const code = yield accountManager.getSuggestedLanguageCode();
            if(disposed || !code || code === I18n.getLastRequestedLangCode())
                return;
            const [strings] = yield Promise.all([
                langPackManager.getStrings(code, [LANGUAGE_KEY]),
                I18n.getCacheLangPackAndApply()
            ]);
            if(disposed)
                return;
            suggestedLanguageCode = code;
            const suggestedText = formatSuggestedText(strings);
            yield loadFonts({text: [suggestedText]});
            if(disposed)
                return;
            text.value = suggestedText;
            visible.value = true;
        }
        catch(err) {
            if(!disposed)
                console.warn('[Auth] suggested language unavailable', err);
        }
    });
}
function applySuggestedLanguage() {
    return __awaiter(this, void 0, void 0, function* () {
        if(!suggestedLanguageCode || submitting.value)
            return;
        appliedAlready = true;
        submitting.value = true;
        try {
            yield I18n.getLangPackAndApply(suggestedLanguageCode);
            visible.value = false;
        }
        finally {
            if(!disposed)
                submitting.value = false;
        }
    });
}
onMounted(() => {
    i18nAdapter.subscribe((event) => {
        if(event.reason === 'language_apply')
            visible.value = false;
    }, lifecycle);
    if(!appliedAlready)
        void loadSuggestedLanguage();
});
onUnmounted(() => {
    disposed = true;
    lifecycle.dispose();
});
</script>

<template lang="pug">
button.btn-primary.btn-secondary.btn-primary-transparent.primary(type="button" data-testid="auth-language-control" :disabled="submitting" v-show="visible" @click="applySuggestedLanguage")
  span {{ text }}
  svg.preloader-circular(v-if="submitting" xmlns="http://www.w3.org/2000/svg" viewBox="25 25 50 50")
    circle.preloader-path(cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10")
</template>
