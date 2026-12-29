import {
  getElectronMultimodalApi,
  isValidMode,
  MODE_MAP,
  MULTIMODAL_MODE_IDS
} from '@/ugram/multimodal/constants';
import {
  addTelegramAccount,
  listTelegramAccounts,
  parseTelegramAccountNumber,
  switchTelegramAccount
} from '@/ugram/multimodal/telegramAccounts';
import {
  applyExternalState,
  applyTelegramAccountsSummary,
  createDefaultAccount,
  createDefaultTelegramAccount,
  createDefaultView,
  DEFAULT_ACCOUNT_ID,
  emitState,
  MAX_ACCOUNT_LABEL_LENGTH,
  postBroadcast,
  shouldUseOverlay,
  state,
  supportsAccountPopover,
  supportsDrawerInset
} from '@/ugram/multimodal/controller/state';
import {sendTelegramAccountRpc} from '@/ugram/multimodal/controller/broadcast';

function validateAccountLabel(label) {
  if(typeof label !== 'string' || !label.trim()) {
    throw new Error('Account label must be a non-empty string');
  }
  const trimmed = label.trim();
  if(trimmed.length > MAX_ACCOUNT_LABEL_LENGTH) {
    throw new Error(`Account label must be at most ${MAX_ACCOUNT_LABEL_LENGTH} characters`);
  }
  return trimmed;
}

function buildPopoverAnchorPayload(anchor) {
  const payload = {open: true};
  if(anchor && typeof anchor === 'object') {
    if(Number.isFinite(Number(anchor.x))) payload.x = Math.round(Number(anchor.x));
    if(Number.isFinite(Number(anchor.y))) payload.y = Math.round(Number(anchor.y));
    if(Number.isFinite(Number(anchor.width)) && Number(anchor.width) > 0) payload.width = Math.round(Number(anchor.width));
    if(Number.isFinite(Number(anchor.height)) && Number(anchor.height) > 0) payload.height = Math.round(Number(anchor.height));
  }
  return payload;
}

function resolveAccountMode(mode) {
  const targetMode = isValidMode(mode) ? mode : state.activeMode;
  if(!isValidMode(targetMode)) {
    throw new Error(`Unsupported Ugram mode: ${String(mode ?? targetMode)}`);
  }
  return targetMode;
}

export function buildModeAccountSummary(modeId) {
  const view = state.views[modeId] || createDefaultView(modeId);
  const base = {
    mode: modeId,
    activeAccountId: view.activeAccountId || (modeId === 'telegram' ? '1' : DEFAULT_ACCOUNT_ID),
    accounts: Array.isArray(view.accounts) ? view.accounts.map((a) => ({...a})) : []
  };
  if(modeId === 'telegram') {
    base.canAddAccount = Boolean(view.canAddAccount);
    base.maxAccounts = Number(view.maxAccounts) || 3;
  }
  return base;
}

export async function refreshTelegramAccountsImpl({silent = false} = {}) {
  if(state.isShellHost || state.isPopoverHost) {
    postBroadcast({type: 'tg-accounts-request'});
    return buildModeAccountSummary('telegram');
  }
  try {
    const summary = await listTelegramAccounts();
    applyTelegramAccountsSummary(summary, {silent});
    if(state.isEmbeddedTelegram) {
      postBroadcast({type: 'tg-accounts-snapshot', summary});
    }
    return summary;
  } catch(_err) {
    return {
      mode: 'telegram',
      activeAccountId: state.views.telegram?.activeAccountId || '1',
      accounts: Array.isArray(state.views.telegram?.accounts) ?
        state.views.telegram.accounts.map((a) => ({...a})) :
        [createDefaultTelegramAccount()],
      canAddAccount: Boolean(state.views.telegram?.canAddAccount),
      maxAccounts: state.views.telegram?.maxAccounts || 3
    };
  }
}

export function toggleAccountMenuImpl(force, anchor = null, {syncOverlayAndInset, setOverlayVisible}) {
  const next = typeof force === 'boolean' ? force : !state.accountMenuOpen;
  const mmApi = getElectronMultimodalApi();
  if(next === state.accountMenuOpen) {
    if(next && anchor && supportsAccountPopover(mmApi)) {
      void mmApi.setAccountPopover(buildPopoverAnchorPayload(anchor));
    }
    return next;
  }
  state.accountMenuOpen = next;
  if(supportsAccountPopover(mmApi)) {
    void mmApi.setAccountPopover(next ? buildPopoverAnchorPayload(anchor) : {open: false});
    emitState();
  } else if(supportsDrawerInset(mmApi)) {
    void syncOverlayAndInset();
    emitState();
  } else {
    const shouldOverlay = shouldUseOverlay(mmApi);
    if(state.overlayVisible !== shouldOverlay) {
      void setOverlayVisible(shouldOverlay);
    } else {
      emitState();
    }
  }
  if(next && state.activeMode === 'telegram') {
    void refreshTelegramAccountsImpl();
  }
  return next;
}

export function updateAccountPopoverBoundsImpl(rect) {
  if(!rect || typeof rect !== 'object') {
    return;
  }
  const mmApi = getElectronMultimodalApi();
  if(!supportsAccountPopover(mmApi) || !state.accountMenuOpen) {
    return;
  }
  const payload = {open: true};
  if(Number.isFinite(Number(rect.width)) && Number(rect.width) > 0) {
    payload.width = Math.round(Number(rect.width));
  }
  if(Number.isFinite(Number(rect.height)) && Number(rect.height) > 0) {
    payload.height = Math.round(Number(rect.height));
  }
  if(payload.width || payload.height) {
    void mmApi.setAccountPopover(payload);
  }
}

export function listAccountsImpl(mode) {
  if(mode !== undefined && mode !== null && mode !== '') {
    return buildModeAccountSummary(resolveAccountMode(mode));
  }

  const result = {};
  for(const modeId of MULTIMODAL_MODE_IDS) {
    result[modeId] = buildModeAccountSummary(modeId);
  }
  return result;
}

export async function addAccountImpl(mode, labelOrOptions) {
  const targetMode = resolveAccountMode(mode);
  const options = typeof labelOrOptions === 'string'
    ? {label: labelOrOptions}
    : (labelOrOptions && typeof labelOrOptions === 'object' ? {...labelOrOptions} : {});

  if(targetMode === 'telegram') {
    if((state.isShellHost || state.isPopoverHost) && state.broadcastChannel) {
      return await sendTelegramAccountRpc('tg-account-add', {options});
    }
    const added = await addTelegramAccount(options);
    await refreshTelegramAccountsImpl();
    return added;
  }

  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.addAccount === 'function') {
    const res = await mmApi.addAccount(targetMode, options);
    if(res && typeof res === 'object') {
      applyExternalState(res, {silent: true});
    }
    emitState();
    return res?.account || state.views[targetMode].accounts.find((a) => a.id === state.views[targetMode].activeAccountId);
  }

  const view = state.views[targetMode];
  const existing = Array.isArray(view.accounts) ? view.accounts : [createDefaultAccount(targetMode)];
  const existingIds = new Set(existing.map((a) => a.id));
  let idx = existing.length + 1;
  while(existingIds.has(`acc-${idx}`)) {
    idx += 1;
  }
  const id = `acc-${idx}`;
  const label = options.label !== undefined ? validateAccountLabel(options.label) : `Account ${idx}`;

  const nextAccount = {
    id,
    label,
    partition: `persist:ugram-${targetMode}-${id}`,
    unreadCount: 0,
    created: true,
    active: true,
    title: MODE_MAP[targetMode].label,
    url: MODE_MAP[targetMode].url
  };
  const nextAccounts = existing.map((a) => ({...a, active: false}));
  nextAccounts.push(nextAccount);
  state.views[targetMode] = {
    ...view,
    activeAccountId: id,
    accounts: nextAccounts
  };
  emitState();
  return {...nextAccount};
}

export async function switchAccountImpl(mode, accountId) {
  const targetMode = resolveAccountMode(mode);
  if(targetMode === 'telegram') {
    const mmApi = getElectronMultimodalApi();
    if(mmApi && typeof mmApi.switchTelegramAccount === 'function') {
      const maxAccounts = Math.max(4, Number(state.views.telegram?.maxAccounts) || 4);
      const accountNumber = parseTelegramAccountNumber(accountId, maxAccounts);
      const res = await mmApi.switchTelegramAccount(accountNumber);
      if(res && typeof res === 'object') {
        applyExternalState(res, {silent: true});
      }
      emitState();
      void refreshTelegramAccountsImpl();
      return {
        id: String(accountNumber),
        accountNumber,
        active: true,
        switched: true
      };
    }
    if((state.isShellHost || state.isPopoverHost) && state.broadcastChannel) {
      return await sendTelegramAccountRpc('tg-account-switch', {accountId});
    }
    const switched = await switchTelegramAccount(accountId);
    await refreshTelegramAccountsImpl();
    return switched;
  }
  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.switchAccount === 'function') {
    const res = await mmApi.switchAccount(targetMode, accountId);
    if(res && typeof res === 'object') {
      applyExternalState(res, {silent: true});
    }
    emitState();
    return res?.account || state.views[targetMode].accounts.find((a) => a.id === state.views[targetMode].activeAccountId);
  }

  const view = state.views[targetMode];
  const existing = Array.isArray(view.accounts) ? view.accounts : [];
  if(!existing.some((a) => a.id === accountId)) {
    throw new Error(`Account not found for ${targetMode}: ${String(accountId)}`);
  }
  const nextAccounts = existing.map((a) => ({...a, active: a.id === accountId}));
  state.views[targetMode] = {
    ...view,
    activeAccountId: accountId,
    accounts: nextAccounts
  };
  emitState();
  return {...nextAccounts.find((a) => a.id === accountId)};
}

export async function renameAccountImpl(mode, accountId, label) {
  const targetMode = resolveAccountMode(mode);
  if(targetMode === 'telegram') {
    throw new Error('Telegram accounts cannot be renamed here; edit your Telegram profile name in Settings');
  }
  const trimmed = validateAccountLabel(label);

  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.renameAccount === 'function') {
    const res = await mmApi.renameAccount(targetMode, accountId, trimmed);
    if(res && typeof res === 'object') {
      applyExternalState(res, {silent: true});
    }
    emitState();
    return res?.account || state.views[targetMode].accounts.find((a) => a.id === accountId);
  }

  const view = state.views[targetMode];
  const existing = Array.isArray(view.accounts) ? view.accounts : [];
  if(!existing.some((a) => a.id === accountId)) {
    throw new Error(`Account not found for ${targetMode}: ${String(accountId)}`);
  }
  const nextAccounts = existing.map((a) => (a.id === accountId ? {...a, label: trimmed} : {...a}));
  state.views[targetMode] = {
    ...view,
    accounts: nextAccounts
  };
  emitState();
  return {...nextAccounts.find((a) => a.id === accountId)};
}

export async function removeAccountImpl(mode, accountId) {
  const targetMode = resolveAccountMode(mode);
  if(targetMode === 'telegram') {
    throw new Error('Telegram accounts cannot be removed here; log out from Telegram Settings');
  }
  if(accountId === DEFAULT_ACCOUNT_ID) {
    throw new Error('Cannot remove the default account');
  }

  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.removeAccount === 'function') {
    const res = await mmApi.removeAccount(targetMode, accountId);
    if(res && typeof res === 'object') {
      applyExternalState(res, {silent: true});
    }
    emitState();
    return {removedAccountId: accountId};
  }

  const view = state.views[targetMode];
  const existing = Array.isArray(view.accounts) ? view.accounts : [];
  if(!existing.some((a) => a.id === accountId)) {
    throw new Error(`Account not found for ${targetMode}: ${String(accountId)}`);
  }
  const nextActive = view.activeAccountId === accountId ? DEFAULT_ACCOUNT_ID : view.activeAccountId;
  const nextAccounts = existing
    .filter((a) => a.id !== accountId)
    .map((a) => ({...a, active: a.id === nextActive}));
  state.views[targetMode] = {
    ...view,
    activeAccountId: nextActive,
    accounts: nextAccounts
  };
  emitState();
  return {removedAccountId: accountId};
}
