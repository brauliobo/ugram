import backend from '@backend';
import {MAX_ACCOUNTS_FREE, MAX_ACCOUNTS_PREMIUM} from '@lib/accounts/constants';
import {rememberPreviousAccount} from '@lib/accounts/rememberPreviousAccount';

const TELEGRAM_ACCOUNTS_STATE_KEY = Symbol.for('ugram.telegramAccounts.state');

const defaultServices = Object.freeze({
  async getAccountController() {
    return (await import('@lib/accounts/accountController')).default;
  },
  async getCurrentAccount() {
    const mod = await import('@lib/accounts/getCurrentAccount');
    return mod.getCurrentAccount();
  },
  async changeAccount(accountNumber, newTab = false, preserveHash = false) {
    const mod = await import('@lib/accounts/changeAccount');
    return mod.changeAccount(accountNumber, newTab, preserveHash);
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

export function formatTelegramUserLabel(user, accountNumber) {
  const fallbackLabel = `Account ${accountNumber}`;
  if(!user || typeof user !== 'object') {
    return {label: fallbackLabel, subtitle: ''};
  }
  const fullName = backend.model.peer.title(user);
  const username = backend.model.peer.activeUsernames(user)[0] || '';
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

async function readSlots(maxSlots) {
  const controller = await getServices().getAccountController();
  const slots = Array.from({length: maxSlots}, (_, index) => index + 1);
  const accounts = await Promise.all(slots.map((slot) => controller.get(slot)));
  const used = new Set(slots.filter((slot) => accounts[slot - 1].userId));
  return {slots, used};
}

function findNextAvailableSlot(slotNumbers, usedSlotNumbers, maxAccounts, currentAccount) {
  return slotNumbers.find(
    (slot) => slot <= maxAccounts && !usedSlotNumbers.has(slot) && slot !== currentAccount
  ) ?? slotNumbers.find((slot) => slot <= maxAccounts && !usedSlotNumbers.has(slot)) ?? null;
}

export async function listTelegramAccounts() {
  const services = getServices();
  const currentAccount = await services.getCurrentAccount();

  const [hasSomeonePremium, {slots, used}, notifications] = await Promise.all([
    backend.session.hasAnyAccountPremium(),
    readSlots(MAX_ACCOUNTS_PREMIUM),
    services.getUiNotificationsManager()
  ]);
  const maxAccounts = hasSomeonePremium ? MAX_ACCOUNTS_PREMIUM : MAX_ACCOUNTS_FREE;
  const notificationsCount = await notifications?.getNotificationsCountForAllAccounts();
  const activeSlots = slots.filter((slot) => used.has(slot) || slot === currentAccount);
  const accounts = await Promise.all(
    activeSlots.map(async(accountNumber) => {
      const account = accountNumber === currentAccount ? backend : backend.forAccount(accountNumber);
      const user = used.has(accountNumber) ? await account.users.getSelf() : undefined;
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

  const nextAvailableSlot = findNextAvailableSlot(slots, used, maxAccounts, currentAccount);
  const canAddAccount = Boolean(nextAvailableSlot) && used.size < maxAccounts;

  return {
    mode: 'telegram',
    activeAccountId: String(currentAccount),
    accounts,
    canAddAccount,
    maxAccounts
  };
}

export function parseTelegramAccountNumber(accountNumberOrId, maxAccounts = MAX_ACCOUNTS_PREMIUM) {
  const limit = Number.isInteger(maxAccounts) && maxAccounts >= 1
    ? maxAccounts
    : MAX_ACCOUNTS_PREMIUM;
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
  const accountNumber = parseTelegramAccountNumber(accountNumberOrId, MAX_ACCOUNTS_PREMIUM);

  const currentAccount = await getServices().getCurrentAccount();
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
  const currentAccount = await getServices().getCurrentAccount();
  const summary = await listTelegramAccounts();

  if(!summary.canAddAccount) {
    throw new Error(
      summary.maxAccounts <= MAX_ACCOUNTS_FREE ?
        `Maximum free Telegram accounts (${summary.maxAccounts}) reached` :
        `Maximum Telegram accounts (${summary.maxAccounts}) reached`
    );
  }

  const {slots, used} = await readSlots(summary.maxAccounts);
  const nextSlot = findNextAvailableSlot(slots, used, summary.maxAccounts, currentAccount);

  if(!nextSlot) {
    throw new Error(`Maximum Telegram accounts (${summary.maxAccounts}) reached`);
  }

  await rememberPreviousAccount(currentAccount);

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
