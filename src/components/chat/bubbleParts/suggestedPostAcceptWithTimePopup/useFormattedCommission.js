import {SUGGESTED_POST_DEFAULT_STARS_COMMISSION} from '@appManagers/constants';
import apiManagerProxy from '@lib/apiManagerProxy';

export function formatSuggestedPostCommission(appConfig = {}) {
  const commission = (appConfig.stars_suggested_post_commission_permille || SUGGESTED_POST_DEFAULT_STARS_COMMISSION) / 1000;
  return {commission, formattedCommission: `${Math.round(commission * 100)}%`};
}

export async function getFormattedCommission() {
  return formatSuggestedPostCommission(await apiManagerProxy.getAppConfig());
}
