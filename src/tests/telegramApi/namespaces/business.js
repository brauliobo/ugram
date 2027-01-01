import {peerUser} from '../world/entities';
import {settingsState} from '../world/settings';

function requirePremium(world, me, error) {
  if(!world.users.get(me)?.premium) {
    throw error('PREMIUM_ACCOUNT_REQUIRED');
  }
}

function toOutputBusinessRecipients(world, me, input, error) {
  const srcFlags = input?.pFlags || {};
  const pFlags = {};
  for(const flag of ['existing_chats', 'new_chats', 'contacts', 'non_contacts', 'exclude_selected']) {
    if(srcFlags[flag]) {
      pFlags[flag] = true;
    }
  }
  const users = input?.users?.length ?
    input.users.map((u) => world.peerFromInput(me, u, error).user_id) :
    undefined;
  return {
    _: 'businessRecipients',
    pFlags,
    ...(users?.length && {users})
  };
}

function nextChatLinkSlug(state) {
  return `link${state.businessChatLinks.length + 1}`;
}

export default {
  'account.getConnectedBots'(params, {world, me}) {
    const bot = settingsState(world, me).connectedBot;
    if(!bot) {
      return {_: 'account.connectedBots', connected_bots: [], users: []};
    }
    const recipients = bot.recipients;
    const usersList = [world.userView(me, bot.bot_id), ...world.peersIn(me, recipients).users];
    return {
      _: 'account.connectedBots',
      connected_bots: [bot],
      users: usersList
    };
  },

  'account.updateBusinessIntro'({intro}, {world, me, error}) {
    requirePremium(world, me, error);
    const state = settingsState(world, me);
    if(!intro || (!intro.title && !intro.description && !intro.sticker)) {
      state.businessIntro = undefined;
      return true;
    }
    state.businessIntro = {
      _: 'businessIntro',
      pFlags: {},
      title: intro.title || '',
      description: intro.description || ''
    };
    return true;
  },

  'account.updateBusinessWorkHours'({business_work_hours}, {world, me, error}) {
    requirePremium(world, me, error);
    const state = settingsState(world, me);
    if(!business_work_hours) {
      state.businessWorkHours = undefined;
      return true;
    }
    state.businessWorkHours = {
      _: 'businessWorkHours',
      pFlags: {...(business_work_hours.pFlags?.open_now && {open_now: true})},
      timezone_id: business_work_hours.timezone_id,
      weekly_open: business_work_hours.weekly_open
    };
    return true;
  },

  'account.updateBusinessLocation'({geo_point, address}, {world, me, error}) {
    requirePremium(world, me, error);
    const state = settingsState(world, me);
    if(!address && !geo_point) {
      state.businessLocation = undefined;
      return true;
    }
    state.businessLocation = {
      _: 'businessLocation',
      pFlags: {},
      address: address ?? '',
      ...(geo_point?._ === 'inputGeoPoint' && {
        geo_point: {_: 'geoPoint', pFlags: {}, lat: geo_point.lat, long: geo_point.long, access_hash: 1}
      })
    };
    return true;
  },

  'account.updateBusinessGreetingMessage'({message}, {world, me, error}) {
    requirePremium(world, me, error);
    const state = settingsState(world, me);
    if(!message) {
      state.businessGreetingMessage = undefined;
      return true;
    }
    state.businessGreetingMessage = {
      _: 'businessGreetingMessage',
      shortcut_id: message.shortcut_id,
      no_activity_days: message.no_activity_days,
      recipients: toOutputBusinessRecipients(world, me, message.recipients, error)
    };
    return true;
  },

  'account.updateBusinessAwayMessage'({message}, {world, me, error}) {
    requirePremium(world, me, error);
    const state = settingsState(world, me);
    if(!message) {
      state.businessAwayMessage = undefined;
      return true;
    }
    state.businessAwayMessage = {
      _: 'businessAwayMessage',
      pFlags: {...(message.pFlags?.offline_only && {offline_only: true})},
      shortcut_id: message.shortcut_id,
      schedule: message.schedule,
      recipients: toOutputBusinessRecipients(world, me, message.recipients, error)
    };
    return true;
  },

  'account.getBusinessChatLinks'(params, {world, me}) {
    return {
      _: 'account.businessChatLinks',
      links: settingsState(world, me).businessChatLinks,
      chats: [],
      users: []
    };
  },

  'account.createBusinessChatLink'({link}, {world, me, error}) {
    requirePremium(world, me, error);
    const state = settingsState(world, me);
    const slug = nextChatLinkSlug(state);
    const entry = {
      _: 'businessChatLink',
      pFlags: {},
      link: `https://t.me/m/${slug}`,
      message: link.message || '',
      ...(link.entities?.length && {entities: link.entities}),
      ...(link.title !== undefined && {title: link.title}),
      views: 0
    };
    state.businessChatLinks.push(entry);
    return entry;
  },

  'account.editBusinessChatLink'({slug, link}, {world, me, error}) {
    requirePremium(world, me, error);
    const state = settingsState(world, me);
    const idx = state.businessChatLinks.findIndex((item) => item.link === slug || item.link.endsWith(`/${slug}`));
    const existing = state.businessChatLinks[idx];
    const updated = {
      _: 'businessChatLink',
      pFlags: {},
      link: existing?.link ?? `https://t.me/m/${slug}`,
      message: link.message || '',
      ...(link.entities?.length && {entities: link.entities}),
      ...(link.title !== undefined && {title: link.title}),
      views: existing?.views ?? 0
    };
    if(idx >= 0) state.businessChatLinks[idx] = updated;
    return updated;
  },

  'account.deleteBusinessChatLink'({slug}, {world, me, error}) {
    requirePremium(world, me, error);
    const state = settingsState(world, me);
    state.businessChatLinks = state.businessChatLinks.filter((item) => item.link !== slug && !item.link.endsWith(`/${slug}`));
    return true;
  },

  'account.resolveBusinessChatLink'({slug}, {world, me}) {
    for(const userId of world.users.keys()) {
      const state = settingsState(world, userId);
      const found = state.businessChatLinks.find((item) => item.link === slug || item.link.endsWith(`/${slug}`));
      if(found) {
        return {
          _: 'account.resolvedBusinessChatLinks',
          pFlags: {},
          peer: peerUser(userId),
          message: found.message,
          ...(found.entities?.length && {entities: found.entities}),
          chats: [],
          users: [world.userView(me, userId)]
        };
      }
    }
    return {
      _: 'account.resolvedBusinessChatLinks',
      pFlags: {},
      peer: peerUser(me),
      message: '',
      chats: [],
      users: [world.userView(me, me)]
    };
  }
};
