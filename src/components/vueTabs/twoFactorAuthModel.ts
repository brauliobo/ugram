import type {AccountPassword} from '@layer';
import matchEmail from '@lib/richTextProcessor/matchEmail';
import type {FormatterArgument, LangPackKey} from '@lib/langPack';
import type {UiManagers} from '@/vue/adapters/managers';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';

export type TwoFactorTabBridge = VueTabBridge & {
  container: HTMLElement
};

export type TwoFactorManagers = {
  passwordManager: Pick<UiManagers['passwordManager'],
    | 'getState'
    | 'updateSettings'
    | 'check'
    | 'confirmPasswordEmail'
    | 'confirmPasswordResetEmail'
    | 'requestRecovery'
    | 'resendPasswordEmail'
    | 'cancelPasswordEmail'
    | 'resetPassword'
    | 'declinePasswordReset'
  >
};

export type TwoFactorSetPayload = {
  messageFor: 'password' | 'email'
};

export type TwoFactorMainPayload = {
  state: AccountPassword,
  plainPassword?: string
};

export type TwoFactorEnterPasswordPayload = {
  state: AccountPassword,
  plainPassword?: string,
  isFirst?: boolean
};

export type TwoFactorReEnterPasswordPayload = {
  state: AccountPassword,
  plainPassword?: string,
  newPassword?: string
};

export type TwoFactorHintPayload = TwoFactorReEnterPasswordPayload;

export type TwoFactorEmailPayload = {
  state: AccountPassword,
  plainPassword?: string,
  newPassword?: string,
  hint?: string,
  isFirst?: boolean,
  justSetPasssword?: boolean
};

export type TwoFactorEmailConfirmationPayload = {
  state: AccountPassword,
  email: FormatterArgument,
  length: number,
  isFirst?: boolean,
  forPasswordReset?: boolean,
  justSetPasssword?: boolean
};

export type TwoFactorNavigation = {
  openSet: (payload: TwoFactorSetPayload) => MaybePromise<unknown>,
  openMain: (payload: TwoFactorMainPayload) => MaybePromise<unknown>,
  openEnterPassword: (payload: TwoFactorEnterPasswordPayload) => MaybePromise<unknown>,
  openReEnterPassword: (payload: TwoFactorReEnterPasswordPayload) => MaybePromise<unknown>,
  openHint: (payload: TwoFactorHintPayload) => MaybePromise<unknown>,
  openEmail: (payload: TwoFactorEmailPayload) => MaybePromise<unknown>,
  openEmailConfirmation: (payload: TwoFactorEmailConfirmationPayload) => MaybePromise<unknown>,
  removeFromHistory?: (tab: TwoFactorTabBridge) => MaybePromise<unknown>,
  sliceToSettings: (tab: TwoFactorTabBridge) => MaybePromise<unknown>,
  sliceToPrivacy?: (tab: TwoFactorTabBridge) => MaybePromise<unknown>,
  sliceToEmail: (tab: TwoFactorTabBridge) => MaybePromise<unknown>
};

export type TwoFactorVisualOptions = {
  staticVisuals?: boolean
};

export type TwoFactorToast = (key: LangPackKey, args?: FormatterArgument[]) => void;

export function isTwoFactorPasswordNew(state: AccountPassword, plainPassword?: string) {
  return !state.pFlags.has_password || !!plainPassword;
}

export function validateTwoFactorPassword(value: string) {
  return value.length > 0;
}

export function validateTwoFactorPasswordConfirmation(expected: string, value: string) {
  return validateTwoFactorPassword(value) && expected === value;
}

export function validateTwoFactorHint(hint: string, password: string) {
  return !hint || hint !== password;
}

export function validateTwoFactorEmail(email: string) {
  const trimmed = email.trim();
  const match = matchEmail(trimmed);
  return !!match && match[0].length === trimmed.length;
}

export function validateTwoFactorCode(code: string, length: number) {
  return code.length === length && /^\d+$/.test(code);
}

export function getTwoFactorErrorType(error: unknown) {
  return typeof error === 'object' && error && 'type' in error ? String(error.type) : '';
}

export function getTwoFactorConfirmationLength(error: unknown) {
  const match = getTwoFactorErrorType(error).match(/^EMAIL_UNCONFIRMED_(\d+)$/);
  return match ? Number(match[1]) : undefined;
}

export function mountTwoFactorTab(tab: TwoFactorTabBridge, variant: string) {
  const classes = ['two-step-verification', ...variant.split(/\s+/).filter(Boolean)];
  tab.container.classList.add(...classes);
  return () => tab.container.classList.remove(...classes);
}

export function createTwoFactorPasswordController(options: {
  tab: TwoFactorTabBridge,
  managers: TwoFactorManagers,
  navigation: TwoFactorNavigation
}) {
  return {
    async checkCurrentPassword(value: string, state: AccountPassword) {
      if(!validateTwoFactorPassword(value)) return {status: 'invalid' as const};

      const auth = await options.managers.passwordManager.check(value, state);
      if(auth?._ === 'auth.authorization') {
        await options.navigation.openMain({state, plainPassword: value});
        await options.navigation.removeFromHistory?.(options.tab);
        return {status: 'authorized' as const, auth};
      }

      return {status: 'rejected' as const, auth};
    },

    openNewPassword(value: string, payload: TwoFactorEnterPasswordPayload) {
      if(!validateTwoFactorPassword(value)) return false;

      void options.navigation.openReEnterPassword({
        state: payload.state,
        newPassword: value,
        plainPassword: payload.plainPassword
      });
      return true;
    }
  };
}

export function createTwoFactorEmailController(options: {
  tab: TwoFactorTabBridge,
  managers: TwoFactorManagers,
  navigation: TwoFactorNavigation,
  payload: TwoFactorEmailPayload
}) {
  const {payload} = options;

  const save = async(email: string) => {
    if(!validateTwoFactorEmail(email)) return {status: 'invalid' as const};

    try {
      await options.managers.passwordManager.updateSettings({
        hint: payload.hint,
        currentPassword: payload.plainPassword,
        newPassword: payload.newPassword,
        email
      });
      await options.navigation.openSet({messageFor: payload.justSetPasssword ? 'password' : 'email'});
      return {status: 'saved' as const};
    } catch(error) {
      const length = getTwoFactorConfirmationLength(error);
      if(length) {
        await options.navigation.openEmailConfirmation({
          state: payload.state,
          email,
          length,
          justSetPasssword: payload.justSetPasssword
        });
        return {status: 'confirmation' as const, length};
      }

      return {status: 'error' as const, error};
    }
  };

  const skip = async() => {
    try {
      await options.managers.passwordManager.updateSettings({
        hint: payload.hint,
        currentPassword: payload.plainPassword,
        newPassword: payload.newPassword,
        email: ''
      });
      await options.navigation.openSet({messageFor: payload.justSetPasssword ? 'password' : 'email'});
      return {status: 'saved' as const};
    } catch(error) {
      return {status: 'error' as const, error};
    }
  };

  return {save, skip};
}

export function createTwoFactorEmailConfirmationController(options: {
  tab: TwoFactorTabBridge,
  managers: TwoFactorManagers,
  navigation: TwoFactorNavigation,
  payload: TwoFactorEmailConfirmationPayload
}) {
  const {payload} = options;

  const confirm = async(code: string) => {
    if(!validateTwoFactorCode(code, payload.length)) return {status: 'invalid-input' as const};

    try {
      if(payload.forPasswordReset) {
        await options.managers.passwordManager.confirmPasswordResetEmail(code);
        await options.navigation.sliceToSettings(options.tab);
        options.tab.close();
      } else {
        await options.managers.passwordManager.confirmPasswordEmail(code);
        await options.navigation.openSet({messageFor: payload.justSetPasssword ? 'password' : 'email'});
      }
      return {status: 'confirmed' as const};
    } catch(error) {
      const type = getTwoFactorErrorType(error);
      if(type === 'CODE_INVALID') return {status: 'invalid' as const, error};
      if(type === 'EMAIL_HASH_EXPIRED') return {status: 'expired' as const, error};
      return {status: 'error' as const, error};
    }
  };

  const resend = () => payload.forPasswordReset ?
    options.managers.passwordManager.requestRecovery() :
    options.managers.passwordManager.resendPasswordEmail();

  const changeEmail = async() => {
    await options.managers.passwordManager.cancelPasswordEmail();
    await options.navigation.sliceToEmail(options.tab);
    options.tab.close();
  };

  return {confirm, resend, changeEmail};
}

export type ForgotPasswordViewState = {
  mode: 'forgot' | 'trouble' | 'pending' | 'ready',
  pendingResetDate?: number
};

function nowInSeconds() {
  return Math.floor(Date.now() / 1000);
}

export function getForgotPasswordViewState(
  state: AccountPassword,
  forEmail: boolean,
  now = nowInSeconds()
): ForgotPasswordViewState {
  const pendingResetDate = state.pending_reset_date;
  if(pendingResetDate && pendingResetDate > now) return {mode: 'pending', pendingResetDate};
  if(pendingResetDate && pendingResetDate <= now) return {mode: 'ready', pendingResetDate};
  return {mode: forEmail ? 'trouble' : 'forgot'};
}

export function createForgotPasswordController(options: {
  tab: TwoFactorTabBridge,
  state: AccountPassword,
  managers: TwoFactorManagers,
  navigation: TwoFactorNavigation,
  forEmail: boolean,
  allowReset: boolean,
  confirmReset: () => Promise<boolean>,
  onToast: TwoFactorToast,
  now?: () => number
}) {
  const listeners = new Set<(state: ForgotPasswordViewState) => void>();
  let pending = false;
  let disposed = false;
  const now = options.now || nowInSeconds;

  const getState = () => getForgotPasswordViewState(options.state, options.forEmail, now());
  const notify = () => {
    if(disposed) return;
    const next = getState();
    listeners.forEach((listener) => listener(next));
  };

  const cancel = async() => {
    if(pending) return false;
    pending = true;
    try {
      await options.managers.passwordManager.declinePasswordReset();
      options.state.pending_reset_date = undefined;
      notify();
      return true;
    } catch{
      options.onToast('Error.AnError');
      return false;
    } finally {
      pending = false;
    }
  };

  const reset = async() => {
    if(pending) return false;
    const view = getState();
    if(options.state.pFlags.has_recovery && !options.forEmail && view.mode !== 'ready') {
      pending = true;
      try {
        const result = await options.managers.passwordManager.requestRecovery();
        await options.navigation.openEmailConfirmation({
          state: options.state,
          email: result.email_pattern,
          length: 6,
          forPasswordReset: true
        });
        return true;
      } catch{
        options.onToast('Error.AnError');
        return false;
      } finally {
        pending = false;
      }
    }

    if(!options.allowReset || !await options.confirmReset()) return false;
    pending = true;
    try {
      const result = await options.managers.passwordManager.resetPassword();
      switch(result._) {
        case 'account.resetPasswordFailedWait':
          options.onToast('ResetPassword.Wait');
          break;
        case 'account.resetPasswordRequestedWait':
          options.state.pending_reset_date = result.until_date;
          notify();
          if(options.forEmail) await options.navigation.sliceToPrivacy?.(options.tab);
          break;
        case 'account.resetPasswordOk':
          options.onToast('ResetPassword.Success');
          await options.navigation.sliceToSettings(options.tab);
          options.tab.close();
          break;
      }
      return true;
    } catch{
      options.onToast('Error.AnError');
      return false;
    } finally {
      pending = false;
    }
  };

  return {
    getState,
    subscribe(listener: (state: ForgotPasswordViewState) => void) {
      listeners.add(listener);
      listener(getState());
      return () => listeners.delete(listener);
    },
    cancel,
    reset,
    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}
