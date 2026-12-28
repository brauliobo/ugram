<script setup vapor>
import {computed} from 'vue';
import {getIconContent} from '@components/icon';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import cancelEvent from '@helpers/dom/cancelEvent';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import MessageEntityText from './MessageEntityText.vue';
import styles from '@components/chat/bubbles/checklist.module.scss';

const props = defineProps({
  avatarControllerFactory: {type: Function, default: undefined},
  completion: {type: Object, default: undefined},
  group: Boolean,
  item: {type: Object, required: true},
  middleware: {type: Function, required: true},
  readonly: Boolean
});
const emit = defineEmits(['toggle']);
const completedById = computed(() => props.completion ? getPeerId(props.completion.completed_by) : 0);

function activate(event) {
  cancelEvent(event);
  emit('toggle', props.item.id);
}
</script>

<template lang="pug">
div(
  :class="[styles.item, readonly ? styles.itemReadonly : styles.itemClickable, completion && styles.itemCompleted]"
  :data-checklist-item-id="item.id"
  role="button"
  tabindex="0"
  :aria-pressed="!!completion"
  @click="activate"
  @keydown.enter="activate"
  @keydown.space="activate"
)
  div(v-if="readonly" :class="styles.itemIcon" aria-hidden="true")
    span.tgico(v-if="completion") {{ getIconContent('check1') }}
    div(v-if="!completion" :class="styles.itemIconDot")
  div(v-if="!readonly" :class="styles.itemCheckbox" aria-hidden="true")
    label.checkbox-field.checkbox-without-caption
      input.checkbox-field-input(type="checkbox" :checked="!!completion" tabindex="-1")
      .checkbox-box
        .checkbox-box-border
        .checkbox-box-background
        svg.checkbox-box-check(viewBox="0 0 24 24")
          use(href="#check" x="-1")
    SessionAvatar(
      :controller-factory="avatarControllerFactory"
      :peer-id="completedById"
      :size="22"
      :middleware="middleware"
    )
  div(:class="styles.itemTitle")
    MessageEntityText(:class="styles.itemTitleText" :value="item.title")
    SessionPeerTitle(
      v-if="group && completion"
      :class="styles.itemCompletedBy"
      :peer-id="completedById"
      only-first-name
    )
</template>
