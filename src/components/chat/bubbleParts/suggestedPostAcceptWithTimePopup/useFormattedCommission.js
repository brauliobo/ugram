import backend from '@backend';
import {SUGGESTED_POST_DEFAULT_STARS_COMMISSION} from '@backend/constants';

export function formatSuggestedPostCommission(appConfig = {}) {
  const commission = (appConfig.stars_suggested_post_commission_permille || SUGGESTED_POST_DEFAULT_STARS_COMMISSION) / 1000;
  return {commission, formattedCommission: `${Math.round(commission * 100)}%`};
}

export async function getFormattedCommission() {
  return formatSuggestedPostCommission(await backend.session.peekAppConfig());
}
