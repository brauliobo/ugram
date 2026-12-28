<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref, toRaw} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import {AvatarNew} from '@components/avatarNew';
import {getBotNameError, getBotUsernameStatusKey, getFullBotUsername} from './createBotHelpers';

const props = defineProps({
  popupProps: {type: Object, required: true},
  controller: {type: Object}
});
const model = toRaw(props.popupProps.model);
const i18n = createI18nAdapter();
const snapshot = ref(model.getSnapshot());
const avatarHost = ref();
let unsubscribe;
let avatar;
const nameError = computed(() => getBotNameError(snapshot.value.botName));
const usernameError = computed(() => ['taken', 'invalid', 'error'].includes(snapshot.value.usernameStatus.state));
const canSubmit = computed(() => !nameError.value && snapshot.value.usernameStatus.state === 'available' && !snapshot.value.pending);
function t(key, args) { return i18n.t(key, args); }
onMounted(() => {
  unsubscribe = model.subscribe((next) => snapshot.value = next);
  if(avatarHost.value && model.options.requestingPeerId) {
    avatar = AvatarNew({peerId: model.options.requestingPeerId, size: 120});
    avatarHost.value.append(avatar.element);
  }
});
onBeforeUnmount(() => { unsubscribe?.(); avatar?.dispose?.(); i18n.dispose?.(); });
</script>

<template lang="pug">
header.popup-header.create-bot-header
  button.popup-close.btn-icon(type="button" :aria-label="t('Close')" :disabled="snapshot.pending" @click="model.requestClose()")
    span.tgico(aria-hidden="true") {{ getIconContent('close') }}
.popup-body.create-bot-body(data-testid="create-bot-popup-content")
  .create-bot-header-content
    .create-bot-avatar(ref="avatarHost")
    h2.create-bot-title {{ t('CreateBot.Title') }}
    p.create-bot-subtitle {{ t('CreateBot.Description', [snapshot.peerTitle]) }}
  section.create-bot-section
    label.create-bot-field(:class="{error: !!nameError}")
      span.create-bot-label {{ t('CreateBot.Name.Label') }}
      input(type="text" maxlength="128" :value="snapshot.botName" data-testid="create-bot-name" @input="model.setBotName($event.target.value)")
    p.create-bot-caption {{ t('CreateBot.Name.Caption') }}
  section.create-bot-section
    label.create-bot-field(:class="{error: usernameError}")
      span.create-bot-label {{ t('CreateBot.Username.Label') }}
      .create-bot-username
        span @
        input(type="text" maxlength="29" autocapitalize="off" autocomplete="off" spellcheck="false" :value="snapshot.username" data-testid="create-bot-username" @input="model.setUsername($event.target.value)")
        span bot
    p.create-bot-caption(:class="{success: snapshot.usernameStatus.state === 'available', error: usernameError}")
      template(v-if="snapshot.usernameStatus.state === 'available'") {{ t('CreateBot.Link', [`t.me/${getFullBotUsername(snapshot.username)}`]) }}
      template(v-else) {{ t(getBotUsernameStatusKey(snapshot.usernameStatus)) }}
  p.popup-native-error(v-if="snapshot.error" role="alert") {{ snapshot.error }}
footer.popup-buttons.create-bot-footer
  button.popup-button.btn.primary.is-cancel(type="button" :disabled="snapshot.pending" @click="model.requestClose()") {{ t('Cancel') }}
  button.popup-button.btn.primary(type="button" :disabled="!canSubmit" data-testid="create-bot-submit" @click="model.submit()") {{ t('CreateBot.Create') }}
</template>

<style scoped>
.create-bot-body { padding: 0 var(--ds-space-4) var(--ds-space-3); }
.create-bot-header { min-height: 2.5rem !important; }
.create-bot-header-content { display: grid; justify-items: center; gap: var(--ds-space-2); padding: var(--ds-space-1) 0 var(--ds-space-4); text-align: center; }
.create-bot-avatar { min-height: 7.5rem; }
.create-bot-title { margin: 0; font-size: var(--type-heading-size); }
.create-bot-subtitle, .create-bot-caption { margin: 0; color: var(--secondary-text-color); font-size: var(--type-caption-size); line-height: 1.35; }
.create-bot-section { display: grid; gap: var(--ds-space-2); padding: var(--ds-space-3); border-radius: var(--ds-radius-xl); background: var(--surface-color); }
.create-bot-section + .create-bot-section { margin-top: var(--ds-space-3); }
.create-bot-field { display: grid; gap: var(--ds-space-1); }
.create-bot-label { color: var(--secondary-text-color); font-size: var(--type-caption-size); }
.create-bot-field input { min-width: 0; width: 100%; padding: var(--ds-space-2-5) var(--ds-space-3); border: 1px solid var(--border-color); border-radius: var(--ds-radius-md-lg); background: transparent; color: var(--primary-text-color); font: inherit; }
.create-bot-field.error input { border-color: var(--danger-color); }
.create-bot-username { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: var(--ds-space-1); }
.create-bot-username input { border: 0; border-bottom: 1px solid var(--border-color); border-radius: 0; padding-inline: var(--ds-space-1); }
.create-bot-caption.error { color: var(--danger-color); }
.create-bot-caption.success { color: var(--primary-color); }
.create-bot-footer { display: grid; grid-template-columns: 1fr 1fr; gap: var(--ds-space-2); padding: var(--ds-space-3) var(--ds-space-4) var(--ds-space-4); }
</style>
