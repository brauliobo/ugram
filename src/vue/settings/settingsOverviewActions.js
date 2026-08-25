export function createSettingsOverviewActions(controller) {
  return {
    premium: () => controller.openPremium(),
    sendGift: () => controller.openGiftRecipients(),
    stars: () => controller.openWallet(false),
    ton: () => controller.openWallet(true)
  };
}
