const TELEGRAM_ACCOUNTS_STATE_KEY = Symbol.for('ugram.telegramAccounts.state');

const FALLBACK_MAX_ACCOUNTS_FREE = 3;
const FALLBACK_MAX_ACCOUNTS_PREMIUM = 4;

async function resolveGlobalOrImport(globalKey, loader) {
  if(typeof window !== 'undefined' && window[globalKey]) {
    return window[globalKey];
  }
  const mod = await loader();
  return mod.default;
}

const defaultServices = Object.freeze({
  async getAccountController() {
    if(typeof window === 'undefined') {
      return null;
    }
    if(window.AccountController) {
      return window.AccountController;
    }
    if(!window.rootScope) {
      return null;
    }
    return resolveGlobalOrImport('AccountController', () => import('@lib/accounts/accountController'));
  },
  async getCurrentAccount() {
    const mod = await import('@lib/accounts/getCurrentAccount');
    return mod.getCurrentAccount();
  },
  async changeAccount(accountNumber, newTab = false, preserveHash = false) {
    const mod = await import('@lib/accounts/changeAccount');
    return mod.changeAccount(accountNumber, newTab, preserveHash);
  },
  async getConstants() {
    const mod = await import('@lib/accounts/constants');
    return {
      MAX_ACCOUNTS_FREE: mod.MAX_ACCOUNTS_FREE ?? FALLBACK_MAX_ACCOUNTS_FREE,
      MAX_ACCOUNTS_PREMIUM: mod.MAX_ACCOUNTS_PREMIUM ?? FALLBACK_MAX_ACCOUNTS_PREMIUM,
      MAX_ACCOUNTS: mod.MAX_ACCOUNTS ?? FALLBACK_MAX_ACCOUNTS_PREMIUM
    };
  },
  getRootScope() {
    return typeof window !== 'undefined' ? window.rootScope || null : null;
  },
  getApiManagerProxy() {
    return typeof window !== 'undefined' ? window.apiManagerProxy || null : null;
  },
  async getCreateProxiedManagersForAccount() {
    if(typeof window === 'undefined' || !window.apiManagerProxy) {
      return null;
    }
    const mod = await import('@lib/getProxiedManagers');
    return mod.createProxiedManagersForAccount;
  },
  getUiNotificationsManager() {
    return typeof window !== 'undefined' ? window.uiNotificationsManager || null : null;
  }
});

const accountsState = globalThis[TELEGRAM_ACCOUNTS_STATE_KEY] || (globalThis[TELEGRAM_ACCOUNTS_STATE_KEY] = {
  services: defaultServices
});

export function setTelegramAccountsServices(overrides) {
  accountsState.services = overrides ? Object.freeze({...defaultServices, ...overrides}) : defaultServices;
}

function getServices() {
  return accountsState.services || defaultServices;
}

function extractUsername(user) {
  if(!user || typeof user !== 'object') {
    return '';
  }
  if(typeof user.username === 'string' && user.username.trim()) {
    return user.username.trim();
  }
  if(Array.isArray(user.usernames)) {
    const active = user.usernames.find((u) => u && u.active && typeof u.username === 'string' && u.username.trim());
    if(active) {
      return active.username.trim();
    }
    const first = user.usernames.find((u) => u && typeof u.username === 'string' && u.username.trim());
    if(first) {
      return first.username.trim();
    }
  }
  return '';
}

export function formatTelegramUserLabel(user, accountNumber) {
  const fallbackLabel = `Account ${accountNumber}`;
  if(!user || typeof user !== 'object') {
    return {label: fallbackLabel, subtitle: ''};
  }
  const fullName = [user.first_name, user.last_name]
    .filter((part) => typeof part === 'string' && part.trim())
    .map((part) => part.trim())
    .join(' ');
  const username = extractUsername(user);
  const handle = username ? `@${username}` : '';

  if(fullName) {
    return {
      label: fullName,
      subtitle: handle
    };
  }
  if(handle) {
    return {
      label: handle,
      subtitle: ''
    };
  }
  return {label: fallbackLabel, subtitle: ''};
}

async function safeGetConstants() {
  try {
    const constants = await getServices().getConstants();
    return {
      MAX_ACCOUNTS_FREE: Number(constants?.MAX_ACCOUNTS_FREE) || FALLBACK_MAX_ACCOUNTS_FREE,
      MAX_ACCOUNTS_PREMIUM: Number(constants?.MAX_ACCOUNTS_PREMIUM) || FALLBACK_MAX_ACCOUNTS_PREMIUM,
      MAX_ACCOUNTS: Number(constants?.MAX_ACCOUNTS) || FALLBACK_MAX_ACCOUNTS_PREMIUM
    };
  } catch(err) {
    return {
      MAX_ACCOUNTS_FREE: FALLBACK_MAX_ACCOUNTS_FREE,
      MAX_ACCOUNTS_PREMIUM: FALLBACK_MAX_ACCOUNTS_PREMIUM,
      MAX_ACCOUNTS: FALLBACK_MAX_ACCOUNTS_PREMIUM
    };
  }
}

async function safeGetCurrentAccount(maxAccountsPremium) {
  try {
    const current = Number(await getServices().getCurrentAccount());
    if(Number.isInteger(current) && current >= 1 && current <= maxAccountsPremium) {
      return current;
    }
  } catch(err) {
    // Fallback to account 1
  }
  return 1;
}

async function readAccountData(accountController, accountNumber) {
  if(!accountController) {
    return {};
  }
  try {
    if(typeof accountController.getAccountData === 'function') {
      return (await accountController.getAccountData(accountNumber)) || {};
    }
    if(typeof accountController.get === 'function') {
      return (await accountController.get(accountNumber)) || {};
    }
  } catch(err) {
    // Ignore storage read errors
  }
  return {};
}

async function safeCall(fn, fallback = null) {
  if(typeof fn !== 'function') {
    return fallback;
  }
  try {
    return await fn();
  } catch(err) {
    return fallback;
  }
}

function findNextAvailableSlot(slotNumbers, usedSlotNumbers, maxAccounts, currentAccount) {
  return slotNumbers.find(
    (slot) => slot <= maxAccounts && !usedSlotNumbers.has(slot) && slot !== currentAccount
  ) ?? slotNumbers.find((slot) => slot <= maxAccounts && !usedSlotNumbers.has(slot)) ?? null;
}

async function resolveUserForAccount({
  accountNumber,
  currentAccount,
  accountData,
  rootScope,
  apiManagerProxy,
  createProxiedManagersForAccount
}) {
  const userId = accountData?.userId;
  const lookups = [
    accountNumber === currentAccount ?
      () => rootScope?.managers?.appUsersManager?.getSelf?.() :
      (typeof createProxiedManagersForAccount === 'function' ?
        () => createProxiedManagersForAccount(accountNumber)?.appUsersManager?.getSelf?.() :
        null),
    userId ? () => rootScope?.managers?.appUsersManager?.getUser?.(userId) : null,
    userId ? () => apiManagerProxy?.getUser?.(userId) : null
  ];

  for(const lookup of lookups) {
    const resolved = await safeCall(lookup, null);
    if(resolved && typeof resolved === 'object') {
      return resolved;
    }
  }

  if(accountData && (accountData.first_name || accountData.last_name || accountData.username)) {
    return accountData;
  }

  return null;
}

export async function listTelegramAccounts() {
  const services = getServices();
  const constants = await safeGetConstants();
  const maxSlots = constants.MAX_ACCOUNTS_PREMIUM;
  const currentAccount = await safeGetCurrentAccount(maxSlots);

  const [
    accountController,
    rootScope,
    apiManagerProxy,
    createProxiedManagersForAccount,
    uiNotificationsManager
  ] = await Promise.all([
    safeCall(() => services.getAccountController()),
    safeCall(() => services.getRootScope()),
    safeCall(() => services.getApiManagerProxy()),
    safeCall(() => services.getCreateProxiedManagersForAccount()),
    safeCall(() => services.getUiNotificationsManager())
  ]);

  const hasSomeonePremium = typeof apiManagerProxy?.hasSomeonePremium === 'function' ?
    Boolean(await safeCall(() => apiManagerProxy.hasSomeonePremium(), Boolean(rootScope?.premium))) :
    Boolean(rootScope?.premium);

  const maxAccounts = hasSomeonePremium ? constants.MAX_ACCOUNTS_PREMIUM : constants.MAX_ACCOUNTS_FREE;

  const notificationsCount = (await safeCall(
    () => uiNotificationsManager?.getNotificationsCountForAllAccounts?.(),
    {}
  )) || {};

  const slotNumbers = Array.from({length: maxSlots}, (_, idx) => idx + 1);
  const slotDataList = await Promise.all(
    slotNumbers.map(async(accountNumber) => ({
      accountNumber,
      data: await readAccountData(accountController, accountNumber)
    }))
  );

  const activeSlots = slotDataList.filter((entry) => Boolean(entry.data?.userId));
  const usedSlotNumbers = new Set(activeSlots.map((entry) => entry.accountNumber));
  if(!usedSlotNumbers.has(currentAccount)) {
    const currentEntry = slotDataList.find((entry) => entry.accountNumber === currentAccount) || {
      accountNumber: currentAccount,
      data: {}
    };
    activeSlots.push(currentEntry);
    activeSlots.sort((a, b) => a.accountNumber - b.accountNumber);
  }

  const accounts = await Promise.all(
    activeSlots.map(async({accountNumber, data}) => {
      const user = await resolveUserForAccount({
        accountNumber,
        currentAccount,
        accountData: data,
        rootScope,
        apiManagerProxy,
        createProxiedManagersForAccount
      });
      const {label, subtitle} = formatTelegramUserLabel(user, accountNumber);
      return {
        id: String(accountNumber),
        accountNumber,
        label,
        subtitle,
        active: accountNumber === currentAccount,
        created: true,
        unreadCount: Number(notificationsCount?.[accountNumber]) || 0,
        isDefault: accountNumber === 1,
        removable: false,
        renamable: false
      };
    })
  );

  const nextAvailableSlot = findNextAvailableSlot(slotNumbers, usedSlotNumbers, maxAccounts, currentAccount);
  const canAddAccount = Boolean(nextAvailableSlot) && usedSlotNumbers.size < maxAccounts;

  return {
    mode: 'telegram',
    activeAccountId: String(currentAccount),
    accounts,
    canAddAccount,
    maxAccounts
  };
}

export function parseTelegramAccountNumber(accountNumberOrId, maxAccounts = FALLBACK_MAX_ACCOUNTS_PREMIUM) {
  const limit = Number.isInteger(maxAccounts) && maxAccounts >= 1
    ? maxAccounts
    : FALLBACK_MAX_ACCOUNTS_PREMIUM;
  if(typeof accountNumberOrId === 'number') {
    if(Number.isInteger(accountNumberOrId) && accountNumberOrId >= 1 && accountNumberOrId <= limit) {
      return accountNumberOrId;
    }
    throw new Error(`Invalid Telegram account number: ${String(accountNumberOrId)}`);
  }
  if(typeof accountNumberOrId === 'string') {
    const trimmed = accountNumberOrId.trim().toLowerCase();
    if(trimmed === 'default') {
      return 1;
    }
    const stripped = trimmed.startsWith('tg-') ? trimmed.slice(3) : trimmed;
    if(/^\d+$/.test(stripped)) {
      const parsed = Number.parseInt(stripped, 10);
      if(parsed >= 1 && parsed <= limit) {
        return parsed;
      }
    }
  }
  throw new Error(`Invalid Telegram account number: ${String(accountNumberOrId)}`);
}

export async function switchTelegramAccount(accountNumberOrId, options = {}) {
  const constants = await safeGetConstants();
  const accountNumber = parseTelegramAccountNumber(accountNumberOrId, constants.MAX_ACCOUNTS_PREMIUM);

  const currentAccount = await safeGetCurrentAccount(constants.MAX_ACCOUNTS_PREMIUM);
  if(accountNumber === currentAccount) {
    return {
      id: String(accountNumber),
      accountNumber,
      active: true,
      switched: false
    };
  }

  await getServices().changeAccount(accountNumber, Boolean(options.newTab), Boolean(options.preserveHash));
  return {
    id: String(accountNumber),
    accountNumber,
    active: true,
    switched: true
  };
}

export async function addTelegramAccount(options = {}) {
  const constants = await safeGetConstants();
  const currentAccount = await safeGetCurrentAccount(constants.MAX_ACCOUNTS_PREMIUM);
  const summary = await listTelegramAccounts();

  if(!summary.canAddAccount) {
    throw new Error(
      summary.maxAccounts <= constants.MAX_ACCOUNTS_FREE ?
        `Maximum free Telegram accounts (${summary.maxAccounts}) reached` :
        `Maximum Telegram accounts (${summary.maxAccounts}) reached`
    );
  }

  const accountController = await safeCall(() => getServices().getAccountController());
  const slotNumbers = Array.from({length: summary.maxAccounts}, (_, idx) => idx + 1);
  const slotDataList = await Promise.all(
    slotNumbers.map(async(slot) => ({slot, data: await readAccountData(accountController, slot)}))
  );
  const usedSlotNumbers = new Set(
    slotDataList.filter((entry) => Boolean(entry.data?.userId)).map((entry) => entry.slot)
  );
  const nextSlot = findNextAvailableSlot(slotNumbers, usedSlotNumbers, summary.maxAccounts, currentAccount);

  if(!nextSlot) {
    throw new Error(`Maximum Telegram accounts (${summary.maxAccounts}) reached`);
  }

  try {
    if(typeof localStorage !== 'undefined') {
      localStorage.setItem('previous-account', String(currentAccount));
    }
  } catch(err) {
    // Ignore storage errors
  }

  await getServices().changeAccount(nextSlot, Boolean(options.newTab), Boolean(options.preserveHash));
  return {
    id: String(nextSlot),
    accountNumber: nextSlot,
    label: `Account ${nextSlot}`,
    subtitle: '',
    active: true,
    created: true,
    unreadCount: 0,
    isDefault: nextSlot === 1,
    removable: false,
    renamable: false
  };
}
