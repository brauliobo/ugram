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

  if(env.DISPLAY) {
    return 'x11';
  }

  if(env.WAYLAND_DISPLAY) {
    return 'wayland';
  }
}

function configureDisplayBackend(commandLine, options) {
  const backend = getDisplayBackend(options);

  if(!backend) {
    return;
  }

  commandLine.appendSwitch('ozone-platform', backend);
  commandLine.appendSwitch('ozone-platform-hint', backend);
}

function getElectronLaunchArgs(args = [], options) {
  const backend = getDisplayBackend(options);

  if(!backend) {
    return args;
  }

  return [`--ozone-platform=${backend}`, `--ozone-platform-hint=${backend}`, ...args];
}

module.exports = {configureDisplayBackend, getDisplayBackend, getElectronLaunchArgs};
