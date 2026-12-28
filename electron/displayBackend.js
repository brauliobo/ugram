const LINUX_PLATFORM = 'linux';
const DISPLAY_BACKENDS = new Set(['wayland', 'x11']);

function getDisplayBackend({platform = process.platform, env = process.env} = {}) {
  if(platform !== LINUX_PLATFORM) {
    return;
  }

  const requestedBackend = env.ELECTRON_OZONE_PLATFORM?.trim().toLowerCase();

  if(requestedBackend) {
    if(!DISPLAY_BACKENDS.has(requestedBackend)) {
      throw new Error(`Unsupported ELECTRON_OZONE_PLATFORM: ${requestedBackend}`);
    }

    return requestedBackend;
  }

  if(env.WAYLAND_DISPLAY || env.XDG_SESSION_TYPE?.trim().toLowerCase() === 'wayland') {
    return 'wayland';
  }

  if(env.DISPLAY) {
    return 'x11';
  }
}

const WAYLAND_WEBRTC_FEATURE = 'WebRTCPipeWireCapturer';

function appendEnableFeature(commandLine, feature) {
  const existing = typeof commandLine.getSwitchValue === 'function'
    ? (commandLine.getSwitchValue('enable-features') || '')
    : '';
  const features = existing
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if(features.includes(feature)) {
    return;
  }

  features.push(feature);
  commandLine.appendSwitch('enable-features', features.join(','));
}

function configureDisplayBackend(commandLine, options) {
  const backend = getDisplayBackend(options);

  if(!backend) {
    return;
  }

  commandLine.appendSwitch('ozone-platform', backend);
  commandLine.appendSwitch('ozone-platform-hint', backend);

  if(backend === 'wayland') {
    appendEnableFeature(commandLine, WAYLAND_WEBRTC_FEATURE);
  }
}

function getElectronLaunchArgs(args = [], options) {
  const backend = getDisplayBackend(options);

  if(!backend) {
    return args;
  }

  const switches = [`--ozone-platform=${backend}`, `--ozone-platform-hint=${backend}`];
  if(backend === 'wayland') {
    switches.push(`--enable-features=${WAYLAND_WEBRTC_FEATURE}`);
  }

  return [...switches, ...args];
}

module.exports = {configureDisplayBackend, getDisplayBackend, getElectronLaunchArgs};
