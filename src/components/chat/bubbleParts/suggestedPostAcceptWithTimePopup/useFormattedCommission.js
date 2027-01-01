import backend from '@backend';

export function formatSuggestedPostCommission(limits) {
  const commission = limits.suggestedPostStarsCommission;
  return {commission, formattedCommission: `${Math.round(commission * 100)}%`};
}

export async function getFormattedCommission() {
  return formatSuggestedPostCommission(await backend.session.getLimits());
}
