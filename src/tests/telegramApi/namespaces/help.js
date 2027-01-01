const DC_ID = 2;

export default {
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
      webfile_dc_id: DC_ID
    };
  },

  'help.getNearestDc'() {
    return {_: 'nearestDc', country: 'US', this_dc: DC_ID, nearest_dc: DC_ID};
  },

  'help.getPeerColors'() {
    return {_: 'help.peerColors', hash: 0, colors: []};
  },

  'help.getPromoData'(params, {world}) {
    return {_: 'help.promoDataEmpty', expires: world.now + 7200};
  },

  'help.getAppConfig'() {
    return {
      _: 'help.appConfig',
      hash: 1,
      config: {
        _: 'jsonObject',
        value: [
          {_: 'jsonObjectValue', key: 'stargifts_pinned_to_top_limit', value: {_: 'jsonNumber', value: 6}}
        ]
      }
    };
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
        country_codes: [{_: 'help.countryCode', country_code: '1'}]
      }],
      hash: 1
    };
  }
};
