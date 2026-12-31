import {defineVaporComponent} from 'vue';
import backend from '@backend';
import {createMyQrCodePopup} from '@components/popups/myQrCode';

const AvatarFixture = defineVaporComponent({
  props: ['peerId', 'size'],
  setup(props) {
    const element = document.createElement('div');
    element.className = 'avatar avatar-gradient';
    element.style.backgroundImage = 'linear-gradient(rgb(80, 160, 240), rgb(40, 100, 200))';
    element.style.height = `${props.size}px`;
    element.style.width = `${props.size}px`;
    element.textContent = 'AB';
    return element;
  }
});

const ThemePickerFixture = defineVaporComponent({
  emits: ['select'],
  props: ['baseTheme', 'selectedId'],
  setup(_props, {emit}) {
    const container = document.createElement('div');
    container.className = 'themes-container';
    container.dataset.testid = 'my-qr-themes';
    const defaultButton = document.createElement('button');
    defaultButton.dataset.testid = 'my-qr-theme-default';
    defaultButton.type = 'button';
    defaultButton.textContent = 'Default';
    defaultButton.addEventListener('click', () => emit('select', {id: ''}));
    const blueButton = document.createElement('button');
    blueButton.dataset.testid = 'my-qr-theme-blue';
    blueButton.type = 'button';
    blueButton.textContent = 'Blue';
    blueButton.addEventListener('click', () => emit('select', window.__myQrCodeE2E.theme));
    container.append(defaultButton, blueButton);
    return container;
  }
});

function createSettingsAdapter() {
  let snapshot = {qrCode: {selectedThemeId: ''}};
  let listener;
  return {
    getSnapshot: () => structuredClone(snapshot),
    setPath(path, value) {
      snapshot = {...snapshot, qrCode: {...snapshot.qrCode, [path.at(-1)]: value}};
      listener?.({settings: structuredClone(snapshot)});
    },
    subscribe(next, lifecycle) {
      listener = next;
      lifecycle.onDispose(() => listener = undefined);
      return () => listener = undefined;
    }
  };
}

function createEventSource() {
  const listeners = new Map();
  return {
    addEventListener(name, listener) {
      listeners.set(name, listener);
    },
    removeEventListener(name) {
      listeners.delete(name);
    }
  };
}

function themeSettings(baseTheme, color) {
  return {
    _: 'themeSettings',
    accent_color: color,
    base_theme: {_: baseTheme},
    pFlags: {},
    wallpaper: {
      _: 'wallPaperNoFile',
      pFlags: {},
      settings: {
        _: 'wallPaperSettings',
        background_color: color,
        second_background_color: color === 0x3390ec ? 0x88b884 : 0x7755cc
      }
    }
  };
}

export function mountMyQrCodeE2E() {
  const launcher = document.createElement('button');
  launcher.dataset.testid = 'my-qr-launcher';
  launcher.textContent = 'Open QR';
  document.body.append(launcher);
  const day = themeSettings('baseThemeClassic', 0x3390ec);
  const night = themeSettings('baseThemeNight', 0x332266);
  const theme = {_: 'theme', id: 7, name: 'fixture', pFlags: {default: true}, settings: [day, night]};
  const calls = [];
  let popup;

  const state = {
    calls,
    launcher,
    theme,
    open(rtl = false) {
      popup = createMyQrCodePopup({
        peer: {_: 'user', first_name: 'Alice', id: 42, username: 'alice'},
        peerId: 42
      }, {
        animate: false,
        animateApp: false,
        avatarComponent: AvatarFixture,
        copyQrCode: async(blob, url) => calls.push(`copy:${blob?.type || 'link'}:${url}`),
        createWallpaperSource: async() => ({
          dispose() {},
          draw(context, width, height) {
            const gradient = context.createLinearGradient(0, 0, width, height);
            gradient.addColorStop(0, '#72aee6');
            gradient.addColorStop(1, '#8062cc');
            context.fillStyle = gradient;
            context.fillRect(0, 0, width, height);
          }
        }),
        eventSource: createEventSource(),
        loadQrConstructor: async() => {
          Object.assign(backend.settings, {getThemes: async() => [theme]});
          return function QRFixture() {};
        },
        myId: 42,
        navigation: false,
        paintQrCode: async({host, size}) => {
          const canvas = document.createElement('canvas');
          canvas.width = size * 3;
          canvas.height = size * 3;
          const context = canvas.getContext('2d');
          context.fillStyle = '#000';
          context.fillRect(0, 0, canvas.width, canvas.height);
          host.append(canvas);
        },
        rtl,
        settingsAdapter: createSettingsAdapter(),
        testId: 'fixture-my-qr',
        themeController: {
          applyTheme(_theme, element) {
            element.style.setProperty('--primary-color', '#3390ec');
          },
          isNight: () => false
        },
        themePickerComponent: ThemePickerFixture
      });
    },
    destroy() {
      popup?.forceHide();
      launcher.remove();
      delete window.__myQrCodeE2E;
    }
  };
  window.__myQrCodeE2E = state;
  return state;
}
