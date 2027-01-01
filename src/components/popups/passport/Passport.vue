<script setup>
import {computed, onMounted, ref, shallowRef} from 'vue';
import backend from '@backend';
import {BackendErrorKind} from '@backend/model';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Row from '@/vue/common/layout/Row.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import PasswordPopup from '@components/popups/PasswordPopup.vue';
import passwordErrorKey from '@components/passwordErrorKey';
import confirmationPopup, {isConfirmationCanceled} from '@components/confirmationPopup';
import {ObjectURLScope} from '@helpers/objectUrl';
import {filterCountries} from '@components/countryInputField';
import {documentFields, fieldType, invalidField, isComplete, kinds, limits, optional, prepareFields, prepareScan, ready, requiredScans} from '@components/popups/passport/documents';

const props = defineProps({
  link: Object,
  close: Function,
  onChange: Function,
  registerCleanup: Function
});
const {t} = createI18nAdapter();
const label = (name) => t('Passport.' + name);
const stage = ref('start');
const busy = ref(false);
const error = ref('');
const state = shallowRef();
const form = shallowRef();
const values = shallowRef({});
const selected = ref({});
const item = shallowRef();
const fields = ref({});
const scans = shallowRef({});
const verification = shallowRef();
const code = ref('');
const urls = new ObjectURLScope();
const languages = shallowRef({});
let session;
let password = '';
let closed = false;
const countries = filterCountries('', true);
const editing = computed(() => values.value[item.value.kind]);
const keys = computed(() => documentFields(item.value, fields.value, languages.value));
const slots = computed(() => [...new Set([...requiredScans(item.value), ...Object.keys(scans.value)])]);
const groups = computed(() => form.value ? form.value.groups : kinds.map((kind) => [{kind}]));
const isReady = (entry) => ready(entry, values.value[entry.kind], languages.value);
const choices = computed(() => groups.value.map((group, index) =>
  group.find((entry) => entry.kind === selected.value[index]) || group.find(isReady)));
const complete = computed(() => choices.value.length && choices.value.every((entry) => entry && isReady(entry)));
const canSave = computed(() => isComplete(item.value, keys.value, fields.value, scans.value));

function fieldError(key) {
  const problem = invalidField(item.value.kind, key, fields.value[key]);
  if(problem) return label(problem);
  if(key.endsWith('Date') || fields.value[key] === editing.value?.fields[key]) return editing.value?.issues[key];
}

function safeUrl(url, success = false) {
  if(!url || !URL.canParse(url)) return;
  const target = new URL(url);
  if(!['https:', 'http:'].includes(target.protocol)) return;
  if(success) target.searchParams.set('tg_passport', 'success');
  return target.href;
}

function clearDraft() {
  urls.dispose();
  fields.value = {};
  scans.value = {};
  verification.value = undefined;
  code.value = '';
  error.value = '';
}

function clear() {
  session = undefined;
  password = '';
  values.value = {};
  form.value = undefined;
  state.value = undefined;
  clearDraft();
}

props.registerCleanup(() => {
  closed = true;
  stage.value = 'closed';
  clear();
});

async function run(action) {
  busy.value = true;
  error.value = '';
  try {
    await action();
  } catch(reason) {
    if(isConfirmationCanceled(reason)) return;
    const kind = backend.model.error.kind(reason);
    if(kind === BackendErrorKind.INVALID_CODE) error.value = t('TwoStepAuth.RecoveryCodeInvalid');
    else if(kind === BackendErrorKind.CODE_EXPIRED) error.value = t('TwoStepAuth.RecoveryCodeExpired');
    else error.value = t(passwordErrorKey(reason));
  } finally {
    busy.value = false;
    if(closed) clear();
  }
}

async function start() {
  const [passwordState, request] = await Promise.all([
    backend.privacy.getTwoFactorState(),
    props.link && backend.passport.getRequest(props.link)
  ]);
  state.value = passwordState;
  form.value = request;
  stage.value = backend.model.auth.hasPassword(passwordState) ? 'password' : 'setup';
}
onMounted(() => run(start));

async function setup() {
  const [{default: sidebar}, {AppTwoStepVerificationTab}] = await Promise.all([
    import('@components/sidebarLeft'), import('@components/solidJsTabs/tabs')
  ]);
  sidebar.createTab(AppTwoStepVerificationTab).open({state: state.value});
  props.close();
}

async function unlock() {
  const result = await backend.passport.unlock({password, state: state.value, form: form.value}).catch(async(reason) => {
    state.value = await backend.privacy.getTwoFactorState();
    throw reason;
  });
  session = result.session;
  values.value = Object.fromEntries(result.values.map((value) => [value.kind, value]));
  if(form.value?.groups.flat().some((entry) => entry.nativeNames)) {
    languages.value = await backend.passport.getLanguages();
  }
  password = '';
  stage.value = 'list';
}

function summary(entry) {
  const value = values.value[entry.kind];
  if(!value) return t('Add');
  const {issues, fields} = value;
  return Object.values(issues)[0] || (!isReady(entry) && label('Incomplete')) || fields.contact ||
    fields.documentNo || fields.streetLine1 || [fields.firstName, fields.lastName].filter(Boolean).join(' ') || label('Saved');
}

function back() {
  stage.value = 'list';
  clearDraft();
}

async function edit(entry, index) {
  clearDraft();
  item.value = {...entry, index};
  const {kind} = entry;
  const saved = await backend.passport.getValue({session, kind, problems: form.value?.problems});
  values.value = {...values.value, [kind]: saved};
  if(saved) {
    fields.value = {...saved.fields};
    if(saved.fields.firstNameNative && !entry.nativeNames) {
      item.value = {...item.value, nativeNames: true};
      languages.value = await backend.passport.getLanguages();
    }
    for(const key of ['expiryDate', 'birthDate']) {
      if(fields.value[key]) fields.value[key] = fields.value[key].split('.').reverse().join('-');
    }
    const next = {};
    for(const [slot, files] of Object.entries(saved.scans)) {
      next[slot] = [];
      for(const {record} of files) {
        const blob = await backend.passport.getScan(session, record);
        if(closed) return;
        next[slot].push({record, url: urls.create(blob)});
      }
    }
    scans.value = next;
  }
  stage.value = 'edit';
}

function setScans(slot, files) {
  scans.value = {...scans.value, [slot]: files};
}

async function addScan(slot, input) {
  const files = Array.from(input.files);
  input.value = '';
  const next = [...(scans.value[slot] || [])];
  if(files.length + next.length > 20) {
    error.value = label('ScanLimit');
    return;
  }
  for(const source of files) {
    const file = await prepareScan(source);
    if(closed) return;
    next.push({file, url: urls.create(file)});
  }
  setScans(slot, next);
}

function removeScan(slot, scan) {
  urls.release(scan.url);
  setScans(slot, scans.value[slot].filter((entry) => entry !== scan));
}

async function save() {
  const {kind, index} = item.value;
  const result = await backend.passport.save({
    session, kind,
    fields: prepareFields(item.value, fields.value, languages.value),
    scans: Object.fromEntries(Object.entries(scans.value).map(([key, files]) =>
      [key, files.map(({record, file}) => ({record, file}))])),
    verification: verification.value && {...verification.value, code: code.value}
  });
  if(result.verification) {
    verification.value = result.verification;
    stage.value = 'code';
    return;
  }
  values.value = {...values.value, [kind]: result.saved};
  selected.value[index] = kind;
  props.onChange?.();
  back();
}

async function remove(all) {
  await confirmationPopup({
    titleLangKey: all ? 'TelegramPassportDelete' : 'Delete',
    descriptionLangKey: all ? 'TelegramPassportDeleteAlert' : 'Passport.DeleteAlert',
    button: {langKey: 'Delete', isDanger: true}
  });
  const names = all ? Object.keys(values.value).filter((kind) => values.value[kind]) : [item.value.kind];
  await backend.passport.remove(names);
  values.value = Object.fromEntries(Object.entries(values.value).filter(([kind]) => !names.includes(kind)));
  props.onChange?.();
  if(all) props.close();
  else back();
}

async function authorize() {
  await backend.passport.authorize({
    session,
    request: form.value.request,
    choices: choices.value.map((entry) => ({record: values.value[entry.kind].record, requiredScans: requiredScans(entry)}))
  });
  stage.value = 'done';
  clear();
}
</script>

<template lang="pug">
.passport(@keydown.enter.stop)
  .passport-content(:inert="busy")
    template(v-if="stage === 'setup'")
      p {{ label('Setup') }}
      Button(full-width @click="run(setup)") {{ t('TwoStepVerificationSetPassword') }}
    form.passport-content(v-if="stage === 'password'" autocomplete="off" @submit.prevent="run(unlock)")
      p(v-if="form") {{ form.service }} · {{ label('Request') }}
      p {{ label('Unlock') }}
      PasswordPopup(:hint="state.hint" :on-input="(text) => password = text")
      Button(type="submit" full-width) {{ t('Continue') }}
    template(v-if="stage === 'list'")
      template(v-if="form")
        strong {{ form.service }}
        p {{ label('Share') }}
      p(v-else) {{ label('Manage') }}
      .passport-group(v-for="(group, index) in groups" :key="index")
        small(v-if="group.length > 1") {{ label('OneOf') }}
        Row(
          v-for="entry in group"
          :key="entry.kind"
          :title="label(entry.kind)"
          :subtitle="summary(entry)"
          :danger="!!Object.keys(values[entry.kind]?.issues || {}).length"
          :icon="choices[index]?.kind === entry.kind && isReady(entry) ? 'check' : 'edit'"
          :test-id="'passport-' + entry.kind"
          clickable compact
          @click="run(() => edit(entry, index))"
        )
      template(v-if="form")
        a(v-if="safeUrl(form.policy)" :href="safeUrl(form.policy)" target="_blank" rel="noreferrer") {{ label('Policy') }}
        Button(full-width :disabled="!complete" @click="run(authorize)") {{ label('Authorize') }}
      Button(v-else-if="Object.values(values).some(Boolean)" variant="danger" @click="run(() => remove(true))") {{ t('TelegramPassportDelete') }}
    form.passport-content(v-if="stage === 'edit'" autocomplete="off" @submit.prevent="run(save)")
      strong {{ label(item.kind) }}
      p.passport-error(v-if="editing?.issues.general") {{ editing.issues.general }}
      template(v-for="(key, index) in keys" :key="key")
        label(v-if="key === 'gender' || key.endsWith('CountryCode') || key === 'countryCode'")
          span {{ label(key) }}
          select(v-model="fields[key]" required :aria-label="label(key)" :name="key")
            option(disabled value="") —
            template(v-if="key === 'gender'")
              option(value="male") {{ label('Male') }}
              option(value="female") {{ label('Female') }}
            template(v-else)
              option(v-for="country in countries" :key="country.iso2" :value="country.iso2") {{ backend.model.auth.countryLabel(country) }}
          small.passport-error(v-if="editing?.issues[key]") {{ editing.issues[key] }}
        TextField(
          v-else v-model="fields[key]" :name="key" :label="label(key === 'contact' ? item.kind : key)"
          :type="fieldType(item.kind, key)" :required="!optional.has(key)" :autofocus="index === 0"
          :error="fieldError(key)" :maxlength="limits[key] || 255" :spellcheck="false"
        )
      .passport-content(v-for="slot in slots" :key="slot")
        strong {{ label(slot) }}
        small.passport-error(v-if="editing?.issues[slot]") {{ editing.issues[slot] }}
        .passport-scan(v-for="scan in scans[slot]" :key="scan.url")
          img(:src="scan.url" :alt="label(slot)")
          Button(variant="danger" size="sm" @click="removeScan(slot, scan)") {{ t('Remove') }}
        input(
          v-if="!scans[slot]?.length || slot === 'files' || slot === 'translation'"
          type="file" accept="image/*" :name="slot" :aria-label="label(slot)"
          :multiple="slot === 'files' || slot === 'translation'" @change="run(() => addScan(slot, $event.target))"
        )
      Button(type="submit" full-width :disabled="!canSave") {{ t('Save') }}
      Button(v-if="editing" variant="danger" @click="run(() => remove(false))") {{ t('Delete') }}
      Button(variant="ghost" @click="back") {{ t('Cancel') }}
    form.passport-content(v-if="stage === 'code'" @submit.prevent="run(save)")
      p {{ label('CodeSent') }} {{ fields.contact }}
      TextField(v-model="code" :label="label('Code')" inputmode="numeric" :maxlength="verification.length" required autofocus)
      Button(type="submit" :disabled="!code") {{ t('Continue') }}
      Button(variant="ghost" @click="verification = undefined; code = ''; stage = 'edit'") {{ t('Back') }}
    template(v-if="stage === 'done'")
      p {{ label('Success') }}
      a(v-if="safeUrl(link.callback_url)" :href="safeUrl(link.callback_url, true)" rel="noreferrer" target="_blank") {{ label('Return') }}
      Button(full-width @click="close") {{ t('Done') }}
  StateBlock(v-if="busy" compact kind="loading" :message="t('Loading')")
  StateBlock(v-if="error" compact kind="error" :message="error")
  Button(v-if="stage === 'start' && !busy" @click="run(start)") {{ t('Retry') }}
</template>

<style scoped lang="scss">
.passport, .passport-content {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--ds-space-3);
  overflow-wrap: anywhere;
}
.passport-content p, .passport-group small {
  color: var(--secondary-text-color);
  margin: 0;
}
.passport-content select {
  display: block;
  width: 100%;
  background: var(--surface-color);
  color: inherit;
  border: 1px solid var(--border-color);
  padding: var(--ds-space-3);
  border-radius: var(--ds-radius-md);
}
.passport-content input[type=file] {
  width: 100%;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
}
.passport-content input::file-selector-button {
  background: var(--ds-hover-surface);
  color: var(--primary-color);
  padding: var(--ds-space-2) var(--ds-space-3);
  margin-inline-end: var(--ds-space-2);
  border: 0;
  border-radius: var(--ds-radius-md);
  font: inherit;
  cursor: pointer;
}
.passport-scan img {
  display: block;
  max-height: 16rem;
  width: 100%;
  object-fit: contain;
}
.passport-error {
  color: var(--danger-color);
}
</style>
