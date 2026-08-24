export var MessagesPrivacyOption;
(function (MessagesPrivacyOption) {
    MessagesPrivacyOption[MessagesPrivacyOption["Everybody"] = 1] = "Everybody";
    MessagesPrivacyOption[MessagesPrivacyOption["ContactsAndPremium"] = 2] = "ContactsAndPremium";
    MessagesPrivacyOption[MessagesPrivacyOption["Paid"] = 3] = "Paid";
})(MessagesPrivacyOption || (MessagesPrivacyOption = {}));
;
export const privacyRulesInputKey = 'inputPrivacyKeyNoPaidMessages';
export const defaultPrivacyRules = [
    // This is set by default on the server, there's an error thrown if we try to set it ourselves
    // {
    //   _: 'inputPrivacyValueDisallowAll'
    // },
    {
        _: 'inputPrivacyValueAllowContacts'
    }
];
export const TRANSITION_TIME = 120;
