<script setup lang="ts">
import {onMounted, onUnmounted, ref} from 'vue';

import type {LangPackString} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import I18n from '@lib/langPack';
import loadFonts from '@helpers/dom/loadFonts';
import {createManagerAccess} from '@/vue/adapters/managers';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {subscribeToRootScopeEvent} from '@/vue/adapters/rootScope';

const LANGUAGE_KEY: LangPackKey = 'Login.ContinueOnLanguage';

let appliedAlready = false;

const managerAccess = createManagerAccess();
const accountManager = managerAccess.get('appAccountManager');
const langPackManager = managerAccess.get('appLangPackManager');
const lifecycle = createAdapterLifecycle();
const visible = ref(false);
const submitting = ref(false);
const text = ref('');

let suggestedLanguageCode: string | undefined;
let disposed = false;

function formatSuggestedText(strings: LangPackString[]) {
  const backup: LangPackString[] = [];
  strings.forEach((string) => {
    const backupString = I18n.strings.get(string.key as LangPackKey);
    if(!backupString) return;
    backup.push(backupString);
    I18n.strings.set(string.key as LangPackKey, string);
  });

  const formatted = I18n.format(LANGUAGE_KEY, true);
  backup.forEach((string) => I18n.strings.set(string.key as LangPackKey, string));
  return formatted;
}

async function loadSuggestedLanguage() {
  try {
    const code = await accountManager.getSuggestedLanguageCode();
    if(disposed || !code || code === I18n.getLastRequestedLangCode()) return;

    const [strings] = await Promise.all([
      langPackManager.getStrings(code, [LANGUAGE_KEY]),
      I18n.getCacheLangPackAndApply()
    ]);
    if(disposed) return;

    suggestedLanguageCode = code;
    const suggestedText = formatSuggestedText(strings);
    await loadFonts({text: [suggestedText]});
    if(disposed) return;

    text.value = suggestedText;
    visible.value = true;
  } catch(err) {
    if(!disposed) console.warn('[Auth] suggested language unavailable', err);
  }
}

async function applySuggestedLanguage() {
  if(!suggestedLanguageCode || submitting.value) return;

  appliedAlready = true;
  submitting.value = true;
  try {
    await I18n.getLangPackAndApply(suggestedLanguageCode);
    visible.value = false;
  } finally {
    if(!disposed) submitting.value = false;
  }
}

onMounted(() => {
  subscribeToRootScopeEvent('language_apply', () => {
    visible.value = false;
  }, lifecycle);
  if(!appliedAlready) void loadSuggestedLanguage();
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
