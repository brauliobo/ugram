import {appConfigReactionValues, configReactionFields} from '../world/reactions';

function toJsonValue(value) {
  if(value === null || value === undefined) return {_: 'jsonNull'};
  if(typeof value === 'boolean') return {_: 'jsonBool', value};
  if(typeof value === 'number') return {_: 'jsonNumber', value};
  if(typeof value === 'string') return {_: 'jsonString', value};
  if(Array.isArray(value)) return {_: 'jsonArray', value: value.map(toJsonValue)};
  return {
    _: 'jsonObject',
    value: Object.entries(value).map(([key, v]) => ({_: 'jsonObjectValue', key, value: toJsonValue(v)}))
  };
}

const DC_ID = 2;

export default {
  'help.getTermsOfServiceUpdate'(_, {world, me}) {
    const terms = world.account(me).pendingTerms;
    const expires = world.now + 86400;
    return terms ? {_: 'help.termsOfServiceUpdate', expires, terms_of_service: terms} :
      {_: 'help.termsOfServiceUpdateEmpty', expires};
  },

  'help.acceptTermsOfService'({id}, {world, me}) {
    const account = world.account(me);
    if(account.pendingTerms?.id.data !== id.data) return false;
    delete account.pendingTerms;
    return true;
  },

  'help.saveAppLog'({events}, {world, me}) {
    const account = world.account(me);
    account.appEvents ??= [];
    account.appEvents.push(...events);
    return true;
  },

  'help.getSupport'(_, {world, me}) {
    const support = [...world.users.values()].find((user) => user.support);
    return {_: 'help.support', phone_number: support.phone, user: world.userView(me, support.id)};
  },

  'help.getConfig'(params, {world}) {
    return {
      _: 'config',
      pFlags: {},
      date: world.now,
      expires: world.now + 7200,
      test_mode: false,
      this_dc: DC_ID,
      ...(world.suggestedLanguage && {suggested_lang_code: world.suggestedLanguage, lang_pack_version: 0, base_lang_pack_version: 0}),
      dc_options: [{_: 'dcOption', pFlags: {}, id: DC_ID, ip_address: '127.0.0.1', port: 443}],
      dc_txt_domain_name: 'localhost',
      chat_size_max: 200,
      megagroup_size_max: 200000,
      forwarded_count_max: 100,
      online_update_period_ms: 210000,
      offline_blur_timeout_ms: 5000,
      offline_idle_timeout_ms: 30000,
      online_cloud_timeout_ms: 300000,
      notify_cloud_delay_ms: 30000,
      notify_default_delay_ms: 1500,
      push_chat_period_ms: 60000,
      push_chat_limit: 2,
      edit_time_limit: 172800,
      revoke_time_limit: 0x7fffffff,
      revoke_pm_time_limit: 0x7fffffff,
      rating_e_decay: 2419200,
      stickers_recent_limit: 200,
      channels_read_media_period: 604800,
      call_receive_timeout_ms: 20000,
      call_ring_timeout_ms: 90000,
      call_connect_timeout_ms: 30000,
      call_packet_timeout_ms: 10000,
      me_url_prefix: 'https://t.me/',
      caption_length_max: 1024,
      message_length_max: 4096,
      gif_search_username: 'gif',
      webfile_dc_id: DC_ID,
      ...configReactionFields(world)
    };
  },

  'help.getNearestDc'() {
    return {_: 'nearestDc', country: 'US', this_dc: DC_ID, nearest_dc: DC_ID};
  },

  'help.getPeerColors'() {
    return {_: 'help.peerColors', hash: 0, colors: []};
  },

  'help.getPromoData'(params, {world, me}) {
    const account = me ? world.account(me) : undefined;
    const promo = account?.promoData;
    const pending = world.promoSuggestions || promo?.pendingSuggestions || [];
    const dismissed = [...(account?.dismissedSuggestions || promo?.dismissedSuggestions || [])];
    if(!promo && !pending.length && !dismissed.length) {
      return {_: 'help.promoDataEmpty', expires: world.now + 7200};
    }
    return {
      _: 'help.promoData',
      pFlags: {},
      expires: world.now + 7200,
      ...(promo?.peer ? {peer: promo.peer, ...world.peersIn(me, promo.peer)} : {peer: {_: 'peerUser', user_id: me}, chats: [], users: []}),
      ...(promo?.psaType && {psa_type: promo.psaType}),
      ...(promo?.psaMessage && {psa_message: promo.psaMessage}),
      pending_suggestions: pending.filter((s) => !dismissed.includes(s)),
      dismissed_suggestions: dismissed
    };
  },

  'help.hidePromoData'({peer}, {world, me, error}) {
    world.peerFromInput(me, peer, error);
    const promo = world.account(me).promoData;
    if(promo) {
      promo.peer = undefined;
      promo.psaType = undefined;
      promo.psaMessage = undefined;
    }
    return true;
  },

  'help.getAppConfig'(params, {world}) {
    const entries = {
      stargifts_pinned_to_top_limit: 6,
      stickers_faved_limit_default: 5,
      stickers_faved_limit_premium: 10,
      saved_gifs_limit_default: 200,
      saved_gifs_limit_premium: 400,
      dialog_filters_enabled: true,
      dialog_filters_limit_default: 10,
      dialog_filters_limit_premium: 30,
      dialog_filters_chats_limit_default: 100,
      dialog_filters_chats_limit_premium: 200,
      dialogs_pinned_limit_default: 5,
      dialogs_pinned_limit_premium: 10,
      dialogs_folder_pinned_limit_default: 100,
      dialogs_folder_pinned_limit_premium: 200,
      chatlist_invites_limit_default: 3,
      chatlist_invites_limit_premium: 100,
      chatlists_joined_limit_default: 2,
      chatlists_joined_limit_premium: 20,
      chatlist_update_period: 3600,
      topics_pinned_limit: 5,
      channels_limit_default: 500,
      channels_limit_premium: 1000,
      saved_dialogs_pinned_limit_default: 5,
      saved_dialogs_pinned_limit_premium: 100,
      giveaway_boosts_per_premium: 4,
      giveaway_add_peers_max: 10,
      giveaway_countries_max: 10,
      giveaway_period_max: 604800,
      stories_pinned_to_top_count_max: 3,
      stories_stealth_past_period: 300,
      stories_stealth_future_period: 1500,
      premium_promo_order: ['double_limits', 'stories', 'voice_to_text', 'faster_download', 'translations'],
      stars_suggested_post_amount_min: 5,
      stars_suggested_post_amount_max: 10000,
      stars_suggested_post_commission_permille: 850,
      stars_suggested_post_age_min: 86400,
      stars_usd_withdraw_rate_x1000: 1300,
      pm_read_date_expire_period: 604800,
      chat_read_mark_size_threshold: 100,
      chat_read_mark_expire_period: 604800,
      quote_length_max: 1024,
      ...(world.appConfig || {})
    };
    return {
      _: 'help.appConfig',
      hash: ++world.now,
      config: {_: 'jsonObject', value: [...toJsonValue(entries).value, ...appConfigReactionValues(world)]}
    };
  },

  'help.dismissSuggestion'({suggestion}, {world, me}) {
    const account = world.account(me);
    account.dismissedSuggestions ??= new Set();
    account.dismissedSuggestions.add(suggestion);
    return true;
  },

  'help.getPremiumPromo'() {
    return {
      _: 'help.premiumPromo',
      status_text: 'Telegram Premium',
      status_entities: [],
      video_sections: [],
      videos: [],
      period_options: [
        {_: 'premiumSubscriptionOption', pFlags: {}, months: 12, currency: 'USD', amount: 2999, bot_url: 'https://t.me/PremiumBot?start=12'},
        {_: 'premiumSubscriptionOption', pFlags: {}, months: 3, currency: 'USD', amount: 1199, bot_url: 'https://t.me/PremiumBot?start=3'}
      ],
      users: []
    };
  },

  'help.getCountriesList'() {
    return {
      _: 'help.countriesList',
      countries: [{
        _: 'help.country',
        pFlags: {},
        iso2: 'US',
        default_name: 'United States',
        country_codes: [{_: 'help.countryCode', country_code: '1', patterns: ['XXX XXX XXXX']}]
      }],
      hash: 1
    };
  }
};
