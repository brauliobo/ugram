import {peerKey} from '../world/entities';
import {channelOf} from './channelsGroups';

function autoSave({world, me}) {
  return world.account(me).autoSave ??= {
    _: 'account.autoSaveSettings',
    users_settings: {_: 'autoSaveSettings'},
    chats_settings: {_: 'autoSaveSettings'},
    broadcasts_settings: {_: 'autoSaveSettings'},
    exceptions: []
  };
}

function browser({world, me}) {
  return world.account(me).browser ??= {
    _: 'account.webBrowserSettings',
    hash: 1,
    pFlags: {},
    external_exceptions: [],
    inapp_exceptions: []
  };
}

export default {
  'account.getAutoSaveSettings'(params, context) {
    const value = autoSave(context);
    return {...value, ...context.world.peersIn(context.me, value.exceptions)};
  },
  'account.saveAutoSaveSettings'({pFlags, peer, settings}, context) {
    const value = autoSave(context);
    if(peer) {
      const target = context.world.peerFromInput(context.me, peer, context.error);
      value.exceptions = value.exceptions.filter((entry) => peerKey(entry.peer) !== peerKey(target));
      value.exceptions.push({_: 'autoSaveException', peer: target, settings});
    } else {
      const scope = ['users', 'chats', 'broadcasts'].find((key) => pFlags[key]);
      if(!scope) throw new Error('Missing auto-save scope');
      value[scope + '_settings'] = settings;
    }
    return true;
  },
  'account.deleteAutoSaveExceptions'(params, context) {
    autoSave(context).exceptions = [];
    return true;
  },
  'account.toggleSponsoredMessages'({enabled}, {world, me}) {
    world.users.get(me).sponsoredEnabled = enabled;
    return true;
  },
  'channels.restrictSponsoredMessages'({channel, restricted}, context) {
    const chat = channelOf(context, channel);
    chat.restrictedSponsored = restricted;
    return context.server.updates(context.me, []);
  },
  'account.getWebBrowserSettings'({hash}, context) {
    const value = browser(context);
    return Number(hash) === value.hash ? {_: 'account.webBrowserSettingsNotModified'} : value;
  },
  'account.updateWebBrowserSettings'({pFlags}, context) {
    const value = browser(context);
    value.pFlags = {...pFlags};
    ++value.hash;
    return value;
  },
  'account.toggleWebBrowserSettingsException'({url, pFlags, open_external_browser}, context) {
    const value = browser(context);
    const domain = new URL(url).hostname;
    for(const key of ['inapp_exceptions', 'external_exceptions']) {
      value[key] = value[key].filter((entry) => entry.domain !== domain);
    }
    const exception = {_: 'webDomainException', domain, url, title: domain};
    if(!pFlags?.delete) {
      const list = open_external_browser ? value.external_exceptions : value.inapp_exceptions;
      list.push(exception);
    }
    ++value.hash;
    return context.server.updates(context.me, [{_: 'updateWebBrowserException', pFlags, open_external_browser, exception}]);
  },
  'account.deleteWebBrowserSettingsExceptions'(params, context) {
    const value = browser(context);
    value.inapp_exceptions = [];
    value.external_exceptions = [];
    ++value.hash;
    return value;
  }
};
