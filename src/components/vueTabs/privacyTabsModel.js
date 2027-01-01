import {PrivacyType} from '@components/privacySectionModel';
import {PrivacyKeyKind} from '@backend/model';
const exceptionTexts = [
    'PrivacySettingsController.NeverAllow',
    'PrivacySettingsController.AlwaysAllow'
];
const privacySections = {
    about: {
        className: 'privacy-about',
        sections: [{
                id: 'about',
                title: 'Privacy.Bio',
                inputKey: PrivacyKeyKind.ABOUT,
                captions: ['Privacy.BioCaption', 'Privacy.BioCaption', 'Privacy.BioCaption'],
                exceptionTexts
            }]
    },
    calls: {
        className: 'privacy-calls',
        sections: [{
                id: 'phone-call',
                title: 'WhoCanCallMe',
                inputKey: PrivacyKeyKind.PHONE_CALL,
                captions: [
                    'PrivacySettingsController.PhoneCallDescription',
                    'PrivacySettingsController.PhoneCallDescription',
                    'PrivacySettingsController.PhoneCallDescription'
                ],
                exceptionTexts
            }, {
                id: 'peer-to-peer',
                title: 'PrivacyP2PHeader',
                inputKey: PrivacyKeyKind.PHONE_P2P,
                captions: [
                    'PrivacySettingsController.P2p.Desc',
                    'PrivacySettingsController.P2p.Desc',
                    'PrivacySettingsController.P2p.Desc'
                ],
                exceptionTexts
            }]
    },
    voices: {
        className: 'privacy-voices',
        sections: [{
                id: 'voice-messages',
                title: 'PrivacyVoiceMessagesTitle',
                inputKey: PrivacyKeyKind.VOICE_MESSAGES,
                captions: ['PrivacyVoiceMessagesInfo', 'PrivacyVoiceMessagesInfo', 'PrivacyVoiceMessagesInfo'],
                exceptionTexts,
                premiumOnly: true,
                premiumCaption: { kind: 'premium', key: 'Privacy.VoiceMessagesPremiumCaption' },
                premiumError: 'PrivacySettings.Voice.PremiumError'
            }]
    },
    addToGroups: {
        className: 'privacy-add-to-groups',
        sections: [{
                id: 'add-to-groups',
                title: 'WhoCanAddMe',
                inputKey: PrivacyKeyKind.CHAT_INVITE,
                captions: [
                    'PrivacySettingsController.GroupDescription',
                    'PrivacySettingsController.GroupDescription',
                    'PrivacySettingsController.GroupDescription'
                ],
                exceptionTexts
            }]
    },
    birthday: {
        className: 'privacy-birthday',
        sections: [{
                id: 'birthday',
                title: 'Privacy.Birthday',
                inputKey: PrivacyKeyKind.BIRTHDAY,
                captions: ['Privacy.BirthdayCaption', 'Privacy.BirthdayCaption', 'Privacy.BirthdayCaption'],
                exceptionTexts
            }]
    },
    forwardMessages: {
        className: 'privacy-forward-messages',
        sections: [{
                id: 'forward-messages',
                title: 'PrivacyForwardsTitle',
                inputKey: PrivacyKeyKind.FORWARDS,
                captions: [
                    'PrivacySettingsController.Forwards.CustomHelp',
                    'PrivacySettingsController.Forwards.CustomHelp',
                    'PrivacySettingsController.Forwards.CustomHelp'
                ],
                exceptionTexts
            }]
    },
    profilePhoto: {
        className: 'privacy-profile-photo',
        sections: [{
                id: 'profile-photo',
                title: 'PrivacyProfilePhotoTitle',
                inputKey: PrivacyKeyKind.PROFILE_PHOTO,
                captions: [
                    'PrivacySettingsController.ProfilePhoto.CustomHelp',
                    'PrivacySettingsController.ProfilePhoto.CustomHelp',
                    'PrivacySettingsController.ProfilePhoto.CustomHelp'
                ],
                exceptionTexts
            }]
    },
    phoneNumber: {
        className: 'privacy-phone-number',
        sections: [{
                id: 'phone-number',
                title: 'PrivacyPhoneTitle',
                inputKey: PrivacyKeyKind.PHONE_NUMBER,
                captions: ['', '', ''],
                exceptionTexts: [
                    'PrivacySettingsController.NeverShare',
                    'PrivacySettingsController.AlwaysShare'
                ]
            }, {
                id: 'added-by-phone',
                title: 'PrivacyPhoneTitle2',
                inputKey: PrivacyKeyKind.ADDED_BY_PHONE,
                captions: ['PrivacyPhoneInfo3', 'PrivacyPhoneInfo3', ''],
                exceptionTexts,
                noExceptions: true,
                skipTypes: [PrivacyType.Nobody]
            }]
    },
    savedMusic: {
        className: 'privacy-saved-music',
        sections: [{
                id: 'saved-music',
                title: 'Privacy.SavedMusic',
                inputKey: PrivacyKeyKind.SAVED_MUSIC,
                captions: ['Privacy.SavedMusicCaption', 'Privacy.SavedMusicCaption', 'Privacy.SavedMusicCaption'],
                exceptionTexts
            }]
    }
};
export function getPrivacyLeafTabDefinition(tabId, phoneNumber) {
    const definition = privacySections[tabId];
    if (tabId !== 'phoneNumber')
        return definition;
    const phoneCaptions = [
        { kind: 'phone', phone: phoneNumber },
        { kind: 'phone', phone: phoneNumber },
        ''
    ];
    return Object.assign(Object.assign({}, definition), { sections: definition.sections.map((section, index) => index === 0 ? Object.assign(Object.assign({}, section), { captions: phoneCaptions }) : section) });
}
