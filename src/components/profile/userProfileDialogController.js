export function createUserProfileDialogController({peerId, close, actions}) {
  const invoke = (action, {closeAfter = false} = {}) => async(...args) => {
    await actions[action](peerId, ...args);
    if(closeAfter) {
      close();
    }
  };

  return {
    addContact: invoke('addContact', {closeAfter: true}),
    block: invoke('block'),
    call: invoke('call', {closeAfter: true}),
    edit: invoke('edit', {closeAfter: true}),
    message: invoke('message', {closeAfter: true}),
    openSection: invoke('openSection', {closeAfter: true}),
    report: invoke('report'),
    share: invoke('share'),
    toggleMute: invoke('toggleMute'),
    unblock: invoke('unblock')
  };
}

export function getUserProfileDialogMoreActions() {
  return [{
    action: 'edit',
    capability: 'editContact',
    icon: 'edit',
    text: 'Edit'
  }, {
    action: 'share',
    capability: 'shareContact',
    icon: 'forward',
    text: 'ShareContact'
  }, {
    action: 'report',
    capability: 'report',
    icon: 'flag',
    text: 'ReportChat'
  }];
}
