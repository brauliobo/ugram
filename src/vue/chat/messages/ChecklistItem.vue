<script setup>
import {computed} from 'vue';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import cancelEvent from '@helpers/dom/cancelEvent';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import MessageEntityText from './MessageEntityText.vue';
import Icon from '@/vue/common/display/Icon.vue';
import Stack from '@/vue/common/layout/Stack.vue';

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
Stack.checklist-item(
  direction="row"
  align="center"
  :class="[readonly ? 'is-readonly' : 'is-clickable', completion && 'is-completed']"
  :data-checklist-item-id="item.id"
  role="button"
  tabindex="0"
  :aria-pressed="!!completion"
  @click="activate"
  @keydown.enter="activate"
  @keydown.space="activate"
)
  .checklist-item__icon(v-if="readonly" aria-hidden="true")
    Icon(v-if="completion" name="check1")
    .checklist-item__icon-dot(v-if="!completion")
  .checklist-item__checkbox(v-if="!readonly" aria-hidden="true")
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
  Stack.checklist-item__title(direction="column" gap="none")
    MessageEntityText.checklist-item__title-text(:value="item.title")
    SessionPeerTitle.checklist-item__completed-by(
      v-if="group && completion"
      :peer-id="completedById"
      only-first-name
    )
</template>

<style scoped lang="scss">
@use '../../../scss/mixins' as *;

.checklist-item {
  --item-background-color: var(--message-background-color);
  gap: var(--ds-space-2-5);
  padding: var(--ds-space-2-5);
  padding-left: var(--ds-space-2-5);
  margin-inline: calc(var(--ds-space-2) * -1);
  min-height: var(--ds-space-10-5);
  background-color: var(--item-background-color);
  cursor: pointer;

  :global(.bubble.is-in) &:hover {
    --item-background-color: var(--light-filled-secondary-text-color);
  }

  &:hover {
    --item-background-color: color-mix(in srgb, var(--message-primary-color) var(--ds-pct-8), var(--message-background-color));
  }

  &.is-completed {
    padding-block: var(--ds-space-px);
  }

  &.is-readonly.is-completed :deep(.checklist-item__title-text) {
    text-decoration: line-through;
  }
}

.checklist-item__checkbox {
  position: relative;
  padding-right: var(--ds-space-3-5);

  :deep(.checkbox-field) {
    --size: var(--ds-space-5-5);
    margin: 0;
    z-index: 1;

    .checkbox-box {
      border-radius: var(--ds-radius-round);
    }

    :global(.bubble.is-out) & .checkbox-box-border {
      border-color: var(--message-out-primary-color);
    }

    .checklist-item.is-completed & {
      box-shadow: 0 0 0 var(--ds-space-0-5) var(--item-background-color);
      border-radius: var(--ds-radius-round);
    }

    :global(html.night .bubble.is-out) & .checkbox-box-check use {
      stroke: var(--item-background-color);
    }
  }

  :deep(.avatar) {
    position: absolute;
    top: 0;
    left: 0;
    opacity: 0;
    transform: scale(0.75);

    @include animation-level-global(2) {
      transition: var(--transition-standard-in);
      transition-property: opacity, transform;
    }

    .checklist-item.is-completed & {
      opacity: 1;
      transform: translateX(var(--ds-space-3-5)) scale(1);
    }
  }
}

.checklist-item__icon {
  color: var(--primary-color);
  font-size: var(--type-body-size);
  display: flex;
  align-items: center;
  justify-content: flex-start;
  width: var(--ds-space-3);
}

.checklist-item__icon-dot {
  width: var(--ds-space-1-25);
  height: var(--ds-space-1-25);
  border-radius: var(--ds-radius-round);
  margin-left: var(--ds-space-1);
  background-color: var(--primary-color);
}

.checklist-item__title {
  font-size: var(--type-body-size);
  line-height: var(--ds-leading-relaxed);
  color: var(--primary-text-color);
}

.checklist-item__completed-by {
  font-size: var(--type-caption-size);
  line-height: var(--type-caption-leading);
  color: var(--secondary-text-color);
  pointer-events: none;
  text-decoration: none;
}
</style>
