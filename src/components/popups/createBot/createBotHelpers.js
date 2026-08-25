export const USERNAME_SUFFIX = 'bot';
export const MIN_USERNAME_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 29;
export const MAX_BOT_NAME_LENGTH = 128;
const USERNAME_REGEX = /^[a-zA-Z][a-zA-Z0-9_]*$/;

export function getBotNameError(value) {
  const name = String(value).trim();
  if(!name) return 'empty';
  if(name.length > MAX_BOT_NAME_LENGTH) return 'tooLong';
  return undefined;
}

export function getFullBotUsername(username) { return String(username) + USERNAME_SUFFIX; }

export function getBotUsernameStatusKey(status = {state: 'idle'}) {
  if(status.state === 'idle') return 'CreateBot.Username.Caption';
  if(status.state === 'loading') return 'CreateBot.Username.Checking';
  if(status.state === 'available') return 'CreateBot.Username.Available';
  if(status.state === 'taken') return 'CreateBot.Username.Taken';
  if(status.state === 'error') return 'CreateBot.Username.Error';
  return ({tooShort: 'CreateBot.Username.TooShort', tooLong: 'CreateBot.Username.TooLong', mustStartLetter: 'CreateBot.Username.MustStartLetter', invalidChars: 'CreateBot.Username.InvalidChars', unknown: 'CreateBot.Username.Invalid'})[status.reason] || 'CreateBot.Username.Invalid';
}

export function validateBotUsername(value) {
  if(!value) return {state: 'idle'};
  if(!/^[a-zA-Z]/.test(value)) return {state: 'invalid', reason: 'mustStartLetter'};
  if(!USERNAME_REGEX.test(value)) return {state: 'invalid', reason: 'invalidChars'};
  if(value.length < MIN_USERNAME_LENGTH) return {state: 'invalid', reason: 'tooShort'};
  if(value.length > MAX_USERNAME_LENGTH) return {state: 'invalid', reason: 'tooLong'};
  return undefined;
}
