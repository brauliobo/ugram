export default function readAvailability(appConfig = {}) {
  return {
    affiliateSetup: !!appConfig.starref_program_allowed,
    affiliateJoin: !!appConfig.starref_connect_allowed,
    ageVerification: !!appConfig.need_age_video_verification,
    autoArchive: !!appConfig.autoarchive_setting_available,
    autoTranslate: appConfig.translations_auto_enabled === 'enabled',
    manualTranslate: appConfig.translations_manual_enabled === 'enabled',
    passkeys: !!appConfig.settings_display_passkeys,
    premiumGiftAttachMenu: !!appConfig.premium_gift_attach_menu_icon,
    premiumPurchase: !appConfig.premium_purchase_blocked,
    primaryEditedDate: !!appConfig.message_primary_edited_date
  };
}
