import PrivacyType from '@appManagers/utils/privacy/privacyType';
import { applyGiftsSettings, applyLastSeenSettings, canHideReadTime, createGiftsSettingsDraft, createLastSeenSettingsDraft, giftsSettingsEqual, lastSeenSettingsEqual } from '@components/vueTabs/privacyGlobalSettingsModel';
const settings = {
    _: 'globalPrivacySettings',
    pFlags: {
        hide_read_marks: true,
        display_gifts_button: true
    },
    disallowed_gifts: {
        _: 'disallowedGiftsSettings',
        pFlags: {
            disallow_unique_stargifts: true
        }
    }
};
describe('privacy global settings model', () => {
    it('gates hide read time by the selected last-seen rule and exceptions', () => {
        expect(canHideReadTime(PrivacyType.Everybody, [])).toBe(false);
        expect(canHideReadTime(PrivacyType.Everybody, [{}])).toBe(true);
        expect(canHideReadTime(PrivacyType.Contacts, [])).toBe(true);
        const draft = createLastSeenSettingsDraft(settings);
        expect(lastSeenSettingsEqual(settings, draft, false)).toBe(false);
        expect(applyLastSeenSettings(settings, draft, false).pFlags.hide_read_marks).toBeUndefined();
        expect(applyLastSeenSettings(settings, draft, true).pFlags.hide_read_marks).toBe(true);
    });
    it('preserves gift type and gift button flags immutably', () => {
        var _a, _b, _c;
        const draft = createGiftsSettingsDraft(settings);
        expect(draft.giftTypes.disallow_unique_stargifts).toBe(false);
        expect(draft.giftTypes.disallow_limited_stargifts).toBe(true);
        expect(draft.showGiftsButton).toBe(true);
        expect(giftsSettingsEqual(settings, draft)).toBe(true);
        draft.giftTypes.disallow_limited_stargifts = false;
        draft.showGiftsButton = false;
        const next = applyGiftsSettings(settings, draft);
        expect(next).not.toBe(settings);
        expect((_a = next.disallowed_gifts) === null || _a === void 0 ? void 0 : _a.pFlags.disallow_limited_stargifts).toBe(true);
        expect((_b = next.disallowed_gifts) === null || _b === void 0 ? void 0 : _b.pFlags.disallow_unique_stargifts).toBe(true);
        expect(next.pFlags.display_gifts_button).toBeUndefined();
        expect((_c = settings.disallowed_gifts) === null || _c === void 0 ? void 0 : _c.pFlags.disallow_limited_stargifts).toBeUndefined();
    });
    it('builds deep-equal TL payloads and round-trips last-seen and gifts drafts', () => {
        const base = {
            _: 'globalPrivacySettings',
            pFlags: {
                hide_read_marks: true,
                display_gifts_button: true
            },
            disallowed_gifts: {
                _: 'disallowedGiftsSettings',
                pFlags: {
                    disallow_unique_stargifts: true
                }
            }
        };
        const lastSeenNext = applyLastSeenSettings(base, {hideReadTime: false}, true);
        expect(lastSeenNext).toStrictEqual({
            _: 'globalPrivacySettings',
            pFlags: {
                display_gifts_button: true
            },
            disallowed_gifts: {
                _: 'disallowedGiftsSettings',
                pFlags: {
                    disallow_unique_stargifts: true
                }
            }
        });
        expect(createLastSeenSettingsDraft(lastSeenNext)).toEqual({hideReadTime: false});

        const giftsDraft = createGiftsSettingsDraft(base);
        giftsDraft.giftTypes.disallow_unique_stargifts = true;
        giftsDraft.showGiftsButton = false;
        const giftsCleared = applyGiftsSettings(base, giftsDraft);
        expect(giftsCleared).toStrictEqual({
            _: 'globalPrivacySettings',
            pFlags: {
                hide_read_marks: true
            }
        });
        expect('disallowed_gifts' in giftsCleared).toBe(false);
        expect(createGiftsSettingsDraft(giftsCleared)).toEqual(giftsDraft);
    });
});
