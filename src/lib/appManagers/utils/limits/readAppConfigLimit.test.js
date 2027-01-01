import {describe, expect, it} from 'vitest';
import readAppConfigLimit from './readAppConfigLimit';
import readAvailability from './readAvailability';
import readFreeze from './readFreeze';
import readLimits from './readLimits';

describe('readAppConfigLimit', () => {
  it('reads default and premium keys from a snapshot', () => {
    const appConfig = {
      recommended_channels_limit_default: 10,
      recommended_channels_limit_premium: 100,
      aicompose_tone_saved_limit_default: 5,
      aicompose_tone_saved_limit_premium: 20
    };
    expect(readAppConfigLimit(appConfig, 'recommendedChannels', false)).toBe(10);
    expect(readAppConfigLimit(appConfig, 'recommendedChannels', true)).toBe(100);
    expect(readAppConfigLimit(appConfig, 'aiTonesSaved', false)).toBe(5);
    expect(readAppConfigLimit(appConfig, 'aiTonesSaved', true)).toBe(20);
  });
});

describe('readLimits / readAvailability / readFreeze', () => {
  it('converts commissions, x1000 rates, file parts, and server flags cleanly', () => {
    const limits = readLimits({
      aicompose_tone_examples_num: 4,
      aicompose_tone_prompt_length_max: 512,
      aicompose_tone_saved_limit_default: 5,
      aicompose_tone_saved_limit_premium: 25,
      aicompose_tone_title_length_max: 16,
      boosts_per_sent_gift: 2,
      giveaway_add_peers_max: 6,
      giveaway_boosts_per_premium: 4,
      giveaway_countries_max: 8,
      giveaway_period_max: 1209600,
      group_emoji_stickers_level_min: 3,
      hidden_members_group_size_min: 200,
      no_forwards_request_expire_period: 43200,
      passkeys_account_passkeys_max: 5,
      poll_answers_max: 10,
      poll_close_period_max: 3600,
      poll_countries_max: 4,
      quote_length_max: 512,
      ringtone_duration_max: 5,
      ringtone_saved_count_max: 50,
      ringtone_size_max: 307200,
      stars_paid_message_commission_permille: 850,
      stars_paid_post_amount_max: 5000,
      stars_paid_reaction_amount_max: 3000,
      stars_stargift_resale_amount_max: 20000,
      stars_stargift_resale_amount_min: 100,
      stars_stargift_resale_commission_permille: 800,
      stars_subscription_amount_max: 2500,
      stars_suggested_post_amount_max: 50000,
      stars_suggested_post_amount_min: 10,
      stars_suggested_post_commission_permille: 700,
      stars_usd_sell_rate_x1000: 1300,
      stars_usd_withdraw_rate_x1000: 1300,
      stories_stealth_future_period: 1500,
      stories_stealth_past_period: 300,
      telegram_antispam_group_size_min: 100,
      ton_stargift_resale_amount_max: 10000000000,
      ton_stargift_resale_amount_min: 1000000000,
      ton_stargift_resale_commission_permille: 900,
      ton_usd_rate: 5.5,
      upload_max_fileparts_default: 4000,
      upload_max_fileparts_premium: 8000
    }, {
      megagroup_size_max: 100000,
      message_length_max: 4096
    }, true);

    expect(limits.aiTonesSaved).toBe(25);
    expect(limits.fileSize).toBe(8000 * 512 * 1024);
    expect(limits.paidMessageCommission).toBe(0.85);
    expect(limits.giftResaleStarsCommission).toBe(0.8);
    expect(limits.giftResaleTonCommission).toBe(0.9);
    expect(limits.suggestedPostStarsCommission).toBe(0.7);
    expect(limits.starsUsdSellRate).toBe(0.013);
    expect(limits.starsUsdWithdrawRate).toBe(0.013);
    expect(limits.tonUsdRate).toBe(5.5);
    expect(limits.supergroupSize).toBe(100000);

    expect(readAvailability({
      autoarchive_setting_available: true,
      need_age_video_verification: true,
      premium_purchase_blocked: true,
      settings_display_passkeys: true,
      translations_auto_enabled: 'enabled',
      translations_manual_enabled: 'disabled',
      premium_gift_attach_menu_icon: true,
      message_primary_edited_date: true
    })).toEqual({
      ageVerification: true,
      autoArchive: true,
      autoTranslate: true,
      manualTranslate: false,
      passkeys: true,
      premiumGiftAttachMenu: true,
      premiumPurchase: false,
      primaryEditedDate: true
    });

    expect(readFreeze({})).toBeUndefined();
    expect(readFreeze({
      freeze_since_date: 100,
      freeze_until_date: 200,
      freeze_appeal_url: 'https://t.me/spambot'
    })).toEqual({
      since: 100,
      until: 200,
      appealUrl: 'https://t.me/spambot'
    });
  });
});
