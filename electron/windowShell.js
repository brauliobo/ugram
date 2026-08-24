const MACOS_PLATFORM = 'darwin';
const MACOS_TITLEBAR_STYLE = 'hiddenInset';

const MACOS_TITLEBAR_DRAG_REGION = {
  top:    0,
  left:   84,
  height: 16
};

function isMacOS(platform) {
  return platform === MACOS_PLATFORM;
}

function getMainWindowOptions({platform, preloadPath, devTools}) {
  const options = {
    width:     1280,
    height:    860,
    minWidth:  900,
    minHeight: 640,
    show:      false,
    title:     'Ugram',
    webPreferences: {
      preload:                     preloadPath,
      contextIsolation:            true,
      nodeIntegration:             false,
      sandbox:                     true,
      webSecurity:                 true,
      allowRunningInsecureContent: false,
      devTools:                    !!devTools
    }
  };

  if(isMacOS(platform)) {
    options.titleBarStyle = MACOS_TITLEBAR_STYLE;
    options.trafficLightPosition = {x: 16, y: 16};
  }

  return options;
}

function getMacOSTitlebarDragRegionStyle() {
  const {top, left, height} = MACOS_TITLEBAR_DRAG_REGION;

  return `
body::before {
  content: '';
  position: fixed;
  top: ${top}px;
  right: 0;
  left: ${left}px;
  height: ${height}px;
  z-index: 2147483647;
  user-select: none;
  app-region: drag;
  -webkit-app-region: drag;
}
`;
}

module.exports = {
  getMacOSTitlebarDragRegionStyle,
  getMainWindowOptions,
  isMacOS
};
