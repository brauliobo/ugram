export default function readFreeze(appConfig) {
  if(!appConfig?.freeze_since_date) {
    return undefined;
  }
  return {
    since: appConfig.freeze_since_date,
    until: appConfig.freeze_until_date,
    appealUrl: appConfig.freeze_appeal_url
  };
}
