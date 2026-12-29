const {
  DEFAULT_ACCOUNT_ID,
  EXTERNAL_SERVICE_CONFIG,
  isExternalMode,
  isWindowUsable,
  makeViewKey
} = require('../multimodalConstants');
const {disposeView} = require('./sessionPermissions');
const {validateAccountLabel} = require('./accountsStore');

function createAccountManager({
  mainWindow,
  accountStore,
  accountMeta,
  views,
  mountedViews,
  ensureModeAccountStore,
  ensureAccountMeta,
  resolveAccountId,
  ensureView,
  buildViewSummary,
  getState,
  getActiveMode,
  setActiveMode,
  syncViewLayout,
  saveAccountsStore,
  emitStateChange,
  switchTelegramAccount
}) {
  function listAccounts(mode) {
    if(mode !== undefined && mode !== null && mode !== '') {
      if(!isExternalMode(mode)) {
        throw new Error(`Unsupported external view mode: ${mode}`);
      }
      const summary = buildViewSummary(mode);
      return {
        mode,
        activeAccountId: summary.activeAccountId,
        accounts:        summary.accounts
      };
    }

    const result = {};
    for(const externalMode of Object.keys(EXTERNAL_SERVICE_CONFIG)) {
      const summary = buildViewSummary(externalMode);
      result[externalMode] = {
        mode:            externalMode,
        activeAccountId: summary.activeAccountId,
        accounts:        summary.accounts
      };
    }
    return result;
  }

  function withAccountState(mode, accountId) {
    const state = getState();
    return {
      ...state,
      account: state.views[mode].accounts.find((acc) => acc.id === accountId)
    };
  }

  async function addAccount(mode, options = {}) {
    if(!isExternalMode(mode)) {
      throw new Error(`Unsupported external view mode: ${mode}`);
    }

    ensureModeAccountStore(mode);
    const opts = typeof options === 'string' ? {label: options} : (options || {});
    const existingIds = new Set(accountStore.accounts[mode].map((acc) => acc.id));

    let index = accountStore.accounts[mode].length + 1;
    while(existingIds.has(`acc-${index}`)) {
      index += 1;
    }
    const id = `acc-${index}`;

    const label = opts.label !== undefined ? validateAccountLabel(opts.label) : `Account ${index}`;

    accountStore.accounts[mode].push({id, label});
    accountStore.activeAccounts[mode] = id;
    ensureAccountMeta(mode, id);
    ensureView(mode, id);

    if(opts.switchMode) {
      setActiveMode(mode);
    }

    syncViewLayout();
    saveAccountsStore();
    emitStateChange();

    return withAccountState(mode, id);
  }

  async function switchAccount(mode, accountId, options = {}) {
    if(mode === 'telegram') {
      if(typeof switchTelegramAccount === 'function') {
        return await switchTelegramAccount(accountId, options);
      }
      throw new Error('Telegram account switching is not available');
    }

    if(!isExternalMode(mode)) {
      throw new Error(`Unsupported external view mode: ${mode}`);
    }

    const resolvedId = resolveAccountId(mode, accountId);
    accountStore.activeAccounts[mode] = resolvedId;
    ensureView(mode, resolvedId);

    if(options?.switchMode) {
      setActiveMode(mode);
    }

    syncViewLayout();
    saveAccountsStore();
    emitStateChange();

    return withAccountState(mode, resolvedId);
  }

  async function renameAccount(mode, accountId, label) {
    if(!isExternalMode(mode)) {
      throw new Error(`Unsupported external view mode: ${mode}`);
    }

    const resolvedId = resolveAccountId(mode, accountId);
    const trimmed = validateAccountLabel(label);

    const entry = accountStore.accounts[mode].find((acc) => acc.id === resolvedId);
    entry.label = trimmed;

    saveAccountsStore();
    emitStateChange();

    return withAccountState(mode, resolvedId);
  }

  async function removeAccount(mode, accountId) {
    if(!isExternalMode(mode)) {
      throw new Error(`Unsupported external view mode: ${mode}`);
    }

    if(accountId === DEFAULT_ACCOUNT_ID) {
      throw new Error('Cannot remove the default account');
    }

    ensureModeAccountStore(mode);
    const idx = accountStore.accounts[mode].findIndex((acc) => acc.id === accountId);
    if(idx === -1) {
      throw new Error(`Account not found for ${mode}: ${accountId}`);
    }

    accountStore.accounts[mode].splice(idx, 1);

    const viewKey = makeViewKey(mode, accountId);
    const view = views.get(viewKey);
    if(view) {
      const contentView = isWindowUsable(mainWindow) ? mainWindow.contentView : null;
      disposeView(view, mountedViews.has(viewKey), contentView);
      mountedViews.delete(viewKey);
      views.delete(viewKey);
    }
    accountMeta.delete(viewKey);

    if(accountStore.activeAccounts[mode] === accountId) {
      accountStore.activeAccounts[mode] = DEFAULT_ACCOUNT_ID;
      if(getActiveMode() === mode) {
        ensureView(mode, DEFAULT_ACCOUNT_ID);
      }
    }

    syncViewLayout();
    saveAccountsStore();
    emitStateChange();

    return {
      ...getState(),
      removedAccountId: accountId
    };
  }

  return {
    addAccount,
    listAccounts,
    removeAccount,
    renameAccount,
    switchAccount
  };
}

module.exports = {
  createAccountManager
};
