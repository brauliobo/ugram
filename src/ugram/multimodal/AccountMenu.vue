<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import appNavigationController from '@components/appNavigationController';
import {getModeMeta} from '@/ugram/multimodal/constants';
import multimodalController from '@/ugram/multimodal/controller';

const props = defineProps({
  snap: {type: Object, required: true},
  anchorEl: {type: Object, default: null},
  popoverMode: {type: Boolean, default: false}
});

const POPOVER_PADDING_X = 24;
const POPOVER_PADDING_Y = 20;

const menuRef = ref(null);
const editingAccountId = ref(null);
const menuLeft = ref('');
let resizeObserver = null;
let unregisterEscape;

const isOpen = computed(() => Boolean(props.snap.accountMenuOpen));
const activeMode = computed(() => props.snap.activeMode || 'telegram');
const modeLabel = computed(() => getModeMeta(activeMode.value).label);
const viewInfo = computed(() => props.snap.views?.[activeMode.value] || {});
const accounts = computed(() => (
  Array.isArray(viewInfo.value.accounts) ? viewInfo.value.accounts : []
));
const visibleAccounts = computed(() => (isOpen.value ? accounts.value : []));
const activeAccountId = computed(() => (
  viewInfo.value.activeAccountId || (activeMode.value === 'telegram' ? '1' : 'default')
));
const canAddAccount = computed(() => (
  activeMode.value === 'telegram' ? viewInfo.value.canAddAccount !== false : true
));
const menuStyle = computed(() => (!props.popoverMode && menuLeft.value ? {left: menuLeft.value} : undefined));

function isRenamable(acc) {
  return acc.renamable !== false;
}

function isRemovable(acc) {
  return acc.removable !== false && acc.id !== 'default' && !acc.isDefault;
}

function updateMenuPosition() {
  if(props.popoverMode) return;
  const rect = props.anchorEl?.getBoundingClientRect?.();
  if(rect && rect.width > 0) {
    const maxLeft = Math.max(8, (window.innerWidth || 1024) - 296);
    menuLeft.value = `${Math.max(8, Math.min(Math.round(rect.left), maxLeft))}px`;
  }
}

function syncPopoverSize() {
  if(!props.popoverMode || !isOpen.value) return;
  const el = menuRef.value;
  if(!el) return;
  const rect = el.getBoundingClientRect?.();
  if(!rect || rect.width <= 0 || rect.height <= 0) return;
  multimodalController.updateAccountPopoverBounds({
    width: Math.ceil(rect.width) + POPOVER_PADDING_X,
    height: Math.ceil(rect.height) + POPOVER_PADDING_Y
  });
}

watch(isOpen, (open) => {
  unregisterEscape?.();
  unregisterEscape = undefined;
  if(open) {
    if(typeof appNavigationController?.registerEscapeHandler === 'function') {
      unregisterEscape = appNavigationController.registerEscapeHandler(() => {
        if(!isOpen.value) return true;
        if(editingAccountId.value) {
          editingAccountId.value = null;
          return false;
        }
        multimodalController.closeAccountMenu();
        return false;
      });
    }
    updateMenuPosition();
    if(props.popoverMode) {
      void nextTick(syncPopoverSize);
    }
  } else {
    editingAccountId.value = null;
  }
}, {immediate: true});

watch([visibleAccounts, editingAccountId, canAddAccount], () => {
  if(props.popoverMode && isOpen.value) {
    void nextTick(syncPopoverSize);
  }
});

function closeMenu() {
  editingAccountId.value = null;
  multimodalController.closeAccountMenu();
}

async function switchAccount(acc) {
  editingAccountId.value = null;
  try {
    await multimodalController.switchAccount(activeMode.value, acc.id);
    multimodalController.closeAccountMenu();
  } catch(err) {
    multimodalController.showToast(err?.message || 'Failed to switch account', 'warn');
  }
}

function startRename(acc) {
  editingAccountId.value = acc.id;
  void nextTick(() => {
    const input = menuRef.value?.querySelector?.(`[data-account-rename-input="${acc.id}"]`);
    if(input) {
      input.focus();
      input.select?.();
    }
  });
}

function cancelRename() {
  editingAccountId.value = null;
}

async function submitRename(event, acc) {
  const input = event.currentTarget?.querySelector?.('input');
  const nextLabel = (input?.value || '').trim();
  if(!nextLabel) {
    multimodalController.showToast('Account name cannot be empty', 'warn');
    return;
  }
  try {
    await multimodalController.renameAccount(activeMode.value, acc.id, nextLabel);
    editingAccountId.value = null;
  } catch(err) {
    multimodalController.showToast(err?.message || 'Failed to rename account', 'warn');
  }
}

async function removeAccount(acc) {
  try {
    await multimodalController.removeAccount(activeMode.value, acc.id);
    multimodalController.showToast(`Removed ${acc.label}`);
  } catch(err) {
    multimodalController.showToast(err?.message || 'Failed to remove account', 'warn');
  }
}

async function addAccount() {
  const mode = activeMode.value;
  editingAccountId.value = null;
  try {
    const added = await multimodalController.addAccount(mode);
    multimodalController.closeAccountMenu();
    multimodalController.showToast(`Added ${added?.label || 'new account'} on ${getModeMeta(mode).label}`);
  } catch(err) {
    multimodalController.showToast(err?.message || 'Failed to add account', 'warn');
  }
}

function onDocumentClick(event) {
  if(!isOpen.value) return;
  const target = event.target;
  if(target instanceof Node && (menuRef.value?.contains(target) || props.anchorEl?.contains(target))) {
    return;
  }
  closeMenu();
}

function onDocumentKeyDown(event) {
  if(event.key !== 'Escape' || !isOpen.value) return;
  if(editingAccountId.value) {
    editingAccountId.value = null;
    return;
  }
  multimodalController.closeAccountMenu();
}

onMounted(() => {
  document.addEventListener('click', onDocumentClick);
  document.addEventListener('keydown', onDocumentKeyDown);
  if(props.popoverMode && typeof ResizeObserver === 'function' && menuRef.value) {
    resizeObserver = new ResizeObserver(() => syncPopoverSize());
    resizeObserver.observe(menuRef.value);
    void nextTick(syncPopoverSize);
  }
});

onBeforeUnmount(() => {
  unregisterEscape?.();
  unregisterEscape = undefined;
  document.removeEventListener('click', onDocumentClick);
  document.removeEventListener('keydown', onDocumentKeyDown);
  if(resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
});
</script>

<template lang="pug">
div#ugram-account-menu.ugram-account-menu(
  ref="menuRef"
  role="menu"
  aria-label="Platform Accounts"
  :class="{'ugram-account-menu--popover': popoverMode}"
  :hidden="!isOpen"
  :style="menuStyle"
)
  .ugram-account-menu__header
    span.ugram-account-menu__title {{ modeLabel }} Accounts
    button.ugram-bridge-btn.ugram-bridge-btn--icon(
      type="button"
      title="Close Accounts Menu"
      data-account-action="close"
      aria-label="Close Accounts Menu"
      @click="closeMenu"
    )
      svg.ugram-multimodal-icon.ugram-multimodal-icon--close(viewBox="0 0 24 24" width="16" height="16" aria-hidden="true")
        path(d="M18 6L6 18M6 6l12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round")

  .ugram-account-menu__list
    .ugram-account-item(
      v-for="acc in visibleAccounts"
      :key="acc.id"
      :class="{'is-active': acc.id === activeAccountId}"
      :data-account-id="acc.id"
    )
      form.ugram-account-item__rename-form(
        v-if="editingAccountId === acc.id && isRenamable(acc)"
        @submit.prevent.stop="submitRename($event, acc)"
      )
        input.ugram-account-item__input(
          type="text"
          maxlength="40"
          :value="acc.label"
          :data-account-rename-input="acc.id"
          aria-label="Account name"
        )
        button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--primary(
          type="submit"
          data-account-action="rename-save"
          :data-account-id="acc.id"
        ) Save
        button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--ghost(
          type="button"
          data-account-action="rename-cancel"
          :data-account-id="acc.id"
          @click.stop="cancelRename"
        ) Cancel

      template(v-else)
        button.ugram-account-item__select(
          type="button"
          role="menuitemradio"
          :aria-checked="acc.id === activeAccountId ? 'true' : 'false'"
          data-account-action="switch"
          :data-account-id="acc.id"
          :title="acc.subtitle ? `${acc.label} (${acc.subtitle})` : acc.label"
          @click.stop="switchAccount(acc)"
        )
          span.ugram-account-item__dot
          span.ugram-account-item__label {{ acc.label }}
          span.ugram-account-item__subtitle(v-if="acc.subtitle") {{ acc.subtitle }}
          span.ugram-account-item__badge(v-if="Number(acc.unreadCount) > 0") {{ Number(acc.unreadCount) > 99 ? '99+' : String(acc.unreadCount) }}

        .ugram-account-item__actions(v-if="isRenamable(acc) || isRemovable(acc)")
          button.ugram-account-item__action(
            v-if="isRenamable(acc)"
            type="button"
            :title="`Rename ${acc.label}`"
            data-account-action="rename"
            :data-account-id="acc.id"
            :aria-label="`Rename ${acc.label}`"
            @click.stop="startRename(acc)"
          )
            svg.ugram-multimodal-icon.ugram-multimodal-icon--edit(viewBox="0 0 24 24" width="16" height="16" aria-hidden="true")
              path(d="M12 20h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round")
              path(d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round")
          button.ugram-account-item__action.ugram-account-item__action--danger(
            v-if="isRemovable(acc)"
            type="button"
            :title="`Remove ${acc.label}`"
            data-account-action="remove"
            :data-account-id="acc.id"
            :aria-label="`Remove ${acc.label}`"
            @click.stop="removeAccount(acc)"
          )
            svg.ugram-multimodal-icon.ugram-multimodal-icon--trash(viewBox="0 0 24 24" width="16" height="16" aria-hidden="true")
              path(d="M3 6h18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round")
              path(d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round")
              path(d="M10 11v6M14 11v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round")

  .ugram-account-menu__footer(:hidden="!canAddAccount")
    button.ugram-account-menu__add(
      type="button"
      data-account-action="add"
      @click="addAccount"
    )
      svg.ugram-multimodal-icon.ugram-multimodal-icon--plus(viewBox="0 0 24 24" width="16" height="16" aria-hidden="true")
        path(d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round")
      span Add Account
</template>
