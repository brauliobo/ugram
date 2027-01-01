import backend from '@backend';
import {PrivacyKeyKind, PrivacyRuleInputKind} from '@backend/model';

export var MessagesPrivacyOption;
(function(MessagesPrivacyOption) {
  MessagesPrivacyOption[MessagesPrivacyOption['Everybody'] = 1] = 'Everybody';
  MessagesPrivacyOption[MessagesPrivacyOption['ContactsAndPremium'] = 2] = 'ContactsAndPremium';
  MessagesPrivacyOption[MessagesPrivacyOption['Paid'] = 3] = 'Paid';
})(MessagesPrivacyOption || (MessagesPrivacyOption = {}));
export const privacyRulesInputKey = PrivacyKeyKind.NO_PAID_MESSAGES;
export function getDefaultPrivacyRules() {
  // DisallowAll is set by default on the server; sending it explicitly returns an error.
  return [
    backend.model.input.privacyRule(PrivacyRuleInputKind.ALLOW_CONTACTS)
  ];
}
export const TRANSITION_TIME = 120;
