<script setup>
import {computed, onBeforeUnmount, onMounted, ref, toRaw} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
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
  Button.popup-close.btn-icon(variant="subtle" size="md" icon="close" icon-size="lg" icon-only :aria-label="t('Close')" :disabled="snapshot.pending" @click="model.requestClose()")
.popup-body.create-bot-body(data-testid="create-bot-popup-content")
  .create-bot-header-content
    .create-bot-avatar(ref="avatarHost")
    h2.create-bot-title {{ t('CreateBot.Title') }}
    p.create-bot-subtitle {{ t('CreateBot.Description', [snapshot.peerTitle]) }}
  section.create-bot-section
    SectionHeader.create-bot-section-header(:title="t('CreateBot.Name.Label')" variant="muted")
    TextField(
      :model-value="snapshot.botName"
      type="text"
      maxlength="128"
      :aria-label="t('CreateBot.Name.Label')"
      :class="{'is-invalid': !!nameError}"
      input-test-id="create-bot-name"
      @input="(value) => model.setBotName(value)"
    )
    p.create-bot-caption {{ t('CreateBot.Name.Caption') }}
  section.create-bot-section
    SectionHeader.create-bot-section-header(:title="t('CreateBot.Username.Label')" variant="muted")
    TextField(
      variant="underline"
      :model-value="snapshot.username"
      type="text"
      maxlength="29"
      autocapitalize="off"
      autocomplete="off"
      spellcheck="false"
      :aria-label="t('CreateBot.Username.Label')"
      :class="{'is-invalid': usernameError}"
      input-test-id="create-bot-username"
      @input="(value) => model.setUsername(value)"
    )
      template(#leading="")
        span @
      template(#trailing="")
        span bot
    p.create-bot-caption(:class="{success: snapshot.usernameStatus.state === 'available', error: usernameError}")
      template(v-if="snapshot.usernameStatus.state === 'available'") {{ t('CreateBot.Link', [`t.me/${getFullBotUsername(snapshot.username)}`]) }}
      template(v-else) {{ t(getBotUsernameStatusKey(snapshot.usernameStatus)) }}
  StateBlock(v-if="snapshot.error" kind="error" compact :message="snapshot.error")
footer.popup-buttons.create-bot-footer
  Button.popup-button.is-cancel(variant="secondary" size="md" full-width :disabled="snapshot.pending" @click="model.requestClose()") {{ t('Cancel') }}
  Button.popup-button(variant="primary" size="md" full-width :disabled="!canSubmit" test-id="create-bot-submit" @click="model.submit()") {{ t('CreateBot.Create') }}
</template>

<style scoped>
.create-bot-body { padding: 0 var(--ds-space-4) var(--ds-space-3); }
.create-bot-header { min-height: var(--ds-space-10) !important; }
.create-bot-header-content { display: grid; justify-items: center; gap: var(--ds-space-2); padding: var(--ds-space-1) 0 var(--ds-space-4); text-align: center; }
.create-bot-avatar { min-height: var(--ds-size-120); }
.create-bot-title { margin: 0; font-size: var(--type-heading-size); }
.create-bot-subtitle, .create-bot-caption { margin: 0; color: var(--secondary-text-color); font-size: var(--type-secondary-size); line-height: var(--type-secondary-leading); }
.create-bot-section { display: grid; gap: var(--ds-space-2); padding: var(--ds-space-3); border-radius: var(--ds-radius-xl); background: var(--surface-color); }
.create-bot-section + .create-bot-section { margin-top: var(--ds-space-3); }
.create-bot-section-header { padding: 0; }
.create-bot-caption.error { color: var(--danger-color); }
.create-bot-caption.success { color: var(--primary-color); }
.create-bot-footer { display: grid; grid-template-columns: 1fr 1fr; gap: var(--ds-space-2); padding: var(--ds-space-3) var(--ds-space-4) var(--ds-space-4); }
</style>
