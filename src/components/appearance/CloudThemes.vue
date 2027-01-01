<script setup>
import {computed, onMounted, ref, shallowRef} from 'vue';
import useAppearanceAction from '@components/appearance/useAppearanceAction';
import backend from '@backend';
import themeController from '@helpers/themeController';
import {copyTmeLink} from '@helpers/copyContact';
import {cloneValue} from '@helpers/object/reconcileValue';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import ThemePreview from '@components/appearance/ThemePreview.vue';
import {toastNew} from '@components/toast';

const props = defineProps({slug: String, close: Function});
const {t} = createI18nAdapter();
const themes = shallowRef([]);
const selected = shallowRef();
const editing = ref(false);
const title = ref('');
const slug = ref('');
const file = shallowRef();
const useCurrent = ref(false);
const {busy, failed, run} = useAppearanceAction();
const saved = computed(() => themes.value.some((theme) => theme.id === selected.value?.id));
const preview = computed(() => editing.value && useCurrent.value ? themeController.getTheme() : selected.value);
const settings = computed(() => themeController.getThemeSettings(preview.value));
const valid = computed(() => title.value.trim() && /^[a-zA-Z0-9_]{5,64}$/.test(slug.value));

async function refresh() {
  themes.value = (await backend.themes.getThemes()).filter((theme) => !backend.model.wallpaper.isDefaultTheme(theme));
}

onMounted(() => run(async() => {
  await refresh();
  if(props.slug) selected.value = await backend.themes.getTheme(props.slug);
}));

function edit(theme) {
  selected.value = theme;
  title.value = theme?.title || '';
  slug.value = theme?.slug || '';
  file.value = undefined;
  useCurrent.value = !theme;
  editing.value = true;
}

async function submit() {
  const changes = {
    title: title.value.trim(),
    slug: slug.value,
    file: file.value,
    settings: useCurrent.value ? cloneValue(themeController.getTheme().settings) : undefined
  };
  selected.value = selected.value ?
    await backend.themes.updateTheme(selected.value, changes) :
    await backend.themes.createTheme(changes);
  editing.value = false;
  toastNew({langPackKey: 'ThemeSaved'});
  await refresh();
}

async function save() {
  await backend.themes.setThemeSaved(selected.value, !saved.value);
  await refresh();
}

async function install() {
  await themeController.installCloudTheme(selected.value);
  props.close();
}

function back() {
  if(editing.value) editing.value = false;
  else selected.value = undefined;
  failed.value = false;
}
</script>

<template lang="pug">
.cloud(:aria-busy="busy")
  span(v-if="busy" role="status") {{ t('Loading') }}
  span(v-if="failed" role="alert") {{ t('ChatAppearanceError') }}
  template(v-if="selected || editing")
    strong {{ editing ? t(selected ? 'EditTheme' : 'CreateTheme') : selected.title }}
    ThemePreview(v-if="settings" :theme="preview")
    span(v-else) {{ t('ThemeUnsupported') }}
    template(v-if="editing")
      TextField(v-model="title" :label="t('ThemeName')" :maxlength="64" input-test-id="theme-title")
      TextField(v-model="slug" :label="t('ThemeLink')" :maxlength="64" input-test-id="theme-slug")
      label(v-if="selected")
        input(type="checkbox" v-model="useCurrent")
        | {{ t('ThemeUseCurrent') }}
      label.file {{ t('ThemeFile') }}
        input(type="file" accept=".tdesktop-theme" @change="file = $event.target.files[0]")
      Button(:disabled="!valid || busy" @click="run(submit)") {{ t('Save') }}
    template(v-else)
      Button(v-if="settings" :disabled="busy" @click="run(install)") {{ t('Apply') }}
      Button(v-if="backend.model.wallpaper.isCreator(selected)" variant="ghost" :disabled="busy" @click="edit(selected)") {{ t('EditTheme') }}
      Button(v-else variant="ghost" :disabled="busy" @click="run(save)") {{ t(saved ? 'RemoveTheme' : 'Save') }}
      Button(variant="ghost" @click="copyTmeLink('addtheme/' + selected.slug)") {{ t('CopyShareLink') }}
    Button(variant="ghost" :disabled="busy" @click="back") {{ t('Back') }}
  template(v-else)
    Button(icon="add" :disabled="busy" @click="edit()") {{ t('CreateTheme') }}
    Button(v-for="theme in themes" :key="theme.id" variant="ghost" :disabled="busy" @click="selected = theme") {{ theme.title }}
</template>

<style scoped>
.cloud, .file { display: grid; gap: var(--ds-space-3); grid-template-columns: minmax(0, 1fr); overflow-wrap: anywhere; }
.file input { max-width: 100%; }
</style>
