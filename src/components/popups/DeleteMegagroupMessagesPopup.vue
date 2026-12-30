<script setup>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import {i18n} from '@lib/langPack';

const props = defineProps({
  className: {type: String, required: true},
  createdFields: {type: Array, required: true},
  hasBanAction: {type: Boolean, required: true},
  communityChatsCount: {type: Number, default: undefined},
  chatPermissionsContainer: {type: Object, default: undefined},
  subscribeState: {type: Function, required: true},
  onRestrictingChange: {type: Function, required: true},
  onExpandPermissions: {type: Function, required: true}
});

const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const banningCount = ref(0);
const communityBanning = ref(false);
const collapsed = ref(true);

const fieldsHostRef = ref(null);
const permissionsHostRef = ref(null);
const communityInfoRef = ref(null);

let unsubscribeState;

const downIcon = getIconContent('down');

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

const additionalActionsTitle = computed(() => t('DeleteAdditionalActions'));
const permissionsTitle = computed(() => t('UserRestrictionsCanDoUsers', [banningCount.value]));
const collapsedLabel = computed(() => {
  const key = collapsed.value ?
    (banningCount.value === 1 ? 'DeleteToggleRestrictUser' : 'DeleteToggleRestrictUsers') :
    (banningCount.value === 1 ? 'DeleteToggleBanUser' : 'DeleteToggleBanUsers');
  return t(key);
});

function toggleCollapsed() {
  collapsed.value = !collapsed.value;
}

function renderCommunityInfo() {
  if(!communityInfoRef.value || !props.communityChatsCount) return;
  communityInfoRef.value.replaceChildren(
    i18n('Community.BanFromCommunityInfo', [props.communityChatsCount])
  );
}

watch(banningCount, (count) => {
  if(!count) {
    collapsed.value = true;
  }
});

watch(collapsed, (isCollapsed) => {
  props.onRestrictingChange(!isCollapsed);
  if(!isCollapsed) {
    props.onExpandPermissions();
  }
}, {immediate: true});

watch(communityBanning, (active) => {
  if(active) {
    queueMicrotask(renderCommunityInfo);
  }
});

i18nAdapter.subscribe(() => {
  languageVersion.value++;
  renderCommunityInfo();
}, lifecycle);

onMounted(() => {
  if(fieldsHostRef.value && props.createdFields.length) {
    fieldsHostRef.value.replaceChildren(...props.createdFields);
  }
  if(permissionsHostRef.value && props.chatPermissionsContainer) {
    permissionsHostRef.value.replaceChildren(props.chatPermissionsContainer);
  }
  unsubscribeState = props.subscribeState(({banningCount: nextCount, communityBanning: nextCommunity}) => {
    banningCount.value = nextCount;
    communityBanning.value = nextCommunity;
  });
});

onBeforeUnmount(() => {
  unsubscribeState?.();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.popup-delete-megagroup-messages-body(data-testid="delete-megagroup-messages-content")
  .sidebar-left-section-container(v-if="props.createdFields.length")
    .sidebar-left-section.no-shadow.no-delimiter
      .sidebar-left-section-content
        .sidebar-left-section-name {{ additionalActionsTitle }}
        div(ref="fieldsHostRef")
  .sidebar-left-section-container(v-if="communityBanning && props.communityChatsCount")
    .sidebar-left-section.no-shadow.no-delimiter
      .sidebar-left-section-content
        .row
          .row-subtitle(ref="communityInfoRef")
  template(v-if="props.hasBanAction")
    .sidebar-left-section-container
      .sidebar-left-section.no-shadow(
        :class="`${props.className}-permissions`"
        :style="{'max-height': collapsed ? '0px' : '712px'}"
      )
        .sidebar-left-section-content
          .sidebar-left-section-name {{ permissionsTitle }}
          div(ref="permissionsHostRef")
    .sidebar-left-section-container(:class="{hide: !banningCount}")
      .sidebar-left-section
        .sidebar-left-section-content
          button.row.row-clickable.hover-effect.primary(
            type="button"
            data-testid="delete-megagroup-toggle-restrict"
            @click="toggleCollapsed"
          )
            .row-title
              div(:class="[`${props.className}-expand-row`, {'is-expanded': !collapsed}]")
                span {{ collapsedLabel }}
                span.tgico(:class="`${props.className}-expand-row-icon`" aria-hidden="true") {{ downIcon }}
</template>

<style lang="scss">
@use "../../scss/shared" as *;

 .popup-delete-megagroup-messages {
  --popup-max-width: var(--ds-size-420);
  --popup-min-width: var(--ds-size-360);
  --disabled-opacity: 1;
  $parent: ".popup";
  @include text-overflow(true);

  #{$parent} {
    &-container {
      max-height: calc(var(--100vh) - var(--ds-size-80));
    }

    &-body {
      margin: 0 calc(var(--ds-space-2) * -1);
    }

    &-header {
      gap: var(--ds-space-4);
    }

    &-buttons {
      margin: calc(var(--ds-space-1) * -1) 0 var(--ds-space-3);
    }
  }

  &-row {
    margin-inline-start: var(--ds-space-14);
    padding-inline-start: var(--ds-space-14);

    &-title {
      display: flex;
      align-items: center;
      gap: var(--ds-space-2);
      font-weight: var(--font-weight-bold);
    }
  }

  &-expand-row {
    color: var(--primary-color);
    display: flex;
    align-items: center;
    gap: var(--ds-space-2);

    &-icon {
      transform: rotate(0deg);

      // @include animation-level(2) {
      //   transition: transform var(--transition-standard-in);
      // }
    }

    &.is-expanded &-icon {
      transform: rotate(180deg);
    }
  }

  &-permissions {
    overflow: hidden;

    @include animation-level(2) {
      transition: max-height var(--transition-standard-in);
    }
  }

  &-avatars {
    --margin-right: calc(var(--ds-space-4-5) * -1);
    --border-size: var(--ds-space-0-5);
  }

  .scrollable-y {
    padding: 0 var(--ds-space-2);

    .scrollable-thumb-container {
      display: none;
    }
  }
}
</style>
