import {nextTick} from 'vue';
import {mountVueRegion} from '@/vue';
import I18n from '@lib/langPack';
import PasswordCard from '@/vue/auth/PasswordCard.vue';
import {mockBackend} from '@/tests/helpers/mockBackend';

async function flush() {
  await nextTick();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('PasswordCard backend contract calls', () => {
  it('loads password state, checks password, and requests recovery through backend.privacy contract methods', async() => {
    const passwordState = {_: 'account.password', hint: 'my hint', pFlags: {has_password: true}};
    const getPasswordState = vi.fn(async() => passwordState);
    const checkPassword = vi.fn(async() => ({_: 'auth.authorization'}));
    const requestPasswordRecovery = vi.fn(async() => ({email_pattern: 'u***@example.com'}));
    const pushToState = vi.fn(async() => undefined);
    mockBackend({
      privacy: {
        getPasswordState,
        checkPassword,
        requestPasswordRecovery
      },
      settings: {
        pushToState
      }
    });

    const prevForgot = I18n.strings.get('ForgotPassword');
    I18n.strings.set('ForgotPassword', {_: 'langPackString', key: 'ForgotPassword', value: 'Forgot? %s'});
    const onToIm = vi.fn();
    const onNavigate = vi.fn();
    const host = document.createElement('div');
    document.body.append(host);
    const handle = mountVueRegion({
      component: PasswordCard,
      props: {
        spec: {},
        onToIm,
        onNavigate
      },
      target: host
    });

    try {
      await flush();
      expect(pushToState).toHaveBeenCalledWith('authState', {_: 'authStatePassword'});
      expect(getPasswordState).toHaveBeenCalledTimes(1);

      const input = host.querySelector('[data-testid="auth-password-input"]');
      input.value = 'secret-pass';
      input.dispatchEvent(new Event('input'));
      await nextTick();

      const form = host.querySelector('form');
      form.dispatchEvent(new Event('submit', {cancelable: true}));
      await flush();

      expect(checkPassword).toHaveBeenCalledWith('secret-pass', passwordState);
      expect(onToIm).toHaveBeenCalledTimes(1);

      const forgotLink = host.querySelector('[data-testid="auth-forgot-password"] a');
      forgotLink.click();
      await flush();
      expect(requestPasswordRecovery).toHaveBeenCalledTimes(1);
      expect(onNavigate).toHaveBeenCalledWith({
        name: 'emailRecover',
        payload: {email_pattern: 'u***@example.com'}
      });
    } finally {
      if(prevForgot) I18n.strings.set('ForgotPassword', prevForgot);
      else I18n.strings.delete('ForgotPassword');
      handle.unmount();
      host.remove();
    }
  });
});
