const {DEFAULT_ACCOUNT_ID, EXTERNAL_SERVICE_CONFIG} = require('../multimodalConstants');
const {buildSpellcheckContextMenuItems} = require('../spellcheck');

function buildContextMenuTemplate({
  mode,
  webContents,
  params,
  accountId = DEFAULT_ACCOUNT_ID,
  isDev = false,
  openExternal = null,
  getShareHandler = null
}) {
  const template = [];
  const spellcheckItems = buildSpellcheckContextMenuItems(webContents, params);
  if(spellcheckItems.length > 0) {
    template.push(...spellcheckItems);
  }
  const selectionText = typeof params?.selectionText === 'string' ? params.selectionText.trim() : '';
  const linkURL = typeof params?.linkURL === 'string' ? params.linkURL : '';
  const srcURL = typeof params?.srcURL === 'string' ? params.srcURL : '';
  const pageURL = typeof params?.pageURL === 'string' ? params.pageURL : (webContents.getURL?.() || '');
  const mediaType = typeof params?.mediaType === 'string' ? params.mediaType : 'none';

  if(params?.isEditable) {
    template.push(
      {label: 'Cut', role: 'cut', enabled: params?.editFlags?.canCut !== false},
      {label: 'Copy', role: 'copy', enabled: params?.editFlags?.canCopy !== false},
      {label: 'Paste', role: 'paste', enabled: params?.editFlags?.canPaste !== false},
      {label: 'Select All', role: 'selectAll'}
    );
  } else if(selectionText) {
    template.push({label: 'Copy', role: 'copy'});
  }

  if(linkURL) {
    template.push({
      label: 'Open Link in Browser',
      click: () => openExternal?.(linkURL)
    });
  }

  if(template.length > 0 && template[template.length - 1]?.type !== 'separator') {
    template.push({type: 'separator'});
  }

  const emitBridgeShare = (target, extra = {}) => {
    const shareHandler = typeof getShareHandler === 'function' ? getShareHandler() : null;
    if(typeof shareHandler !== 'function') {
      return;
    }

    const payload = {
      source:          mode,
      sourceAccountId: accountId,
      target,
      text:            selectionText,
      url:             linkURL || pageURL,
      srcURL:          srcURL || undefined,
      title:           webContents.getTitle?.() || EXTERNAL_SERVICE_CONFIG[mode].title,
      kind:            srcURL && mediaType === 'image' ? 'media' : undefined,
      ...extra
    };

    Promise.resolve(shareHandler(payload)).catch((error) => {
      console.warn('Failed to forward context menu share:', error);
    });
  };

  template.push({
    label: 'Share to Telegram',
    click: () => emitBridgeShare('telegram')
  });

  for(const service of Object.values(EXTERNAL_SERVICE_CONFIG)) {
    if(service.mode === mode) {
      continue;
    }
    template.push({
      label: `Share to ${service.title}`,
      click: () => emitBridgeShare(service.mode)
    });
  }

  template.push({
    label: 'Save to Ugram Bridge',
    click: () => emitBridgeShare('bridge', {switchTab: false})
  });

  if(isDev) {
    template.push(
      {type: 'separator'},
      {
        label: 'Inspect Element',
        click: () => webContents.inspectElement?.(params?.x || 0, params?.y || 0)
      }
    );
  }

  return template;
}

module.exports = {
  buildContextMenuTemplate
};
