import { describe, expect, it } from 'vitest';
import { VERIFICATION_CODES_BOT_ID } from '@appManagers/constants';
import canReportBot from '@appManagers/utils/bots/canReportBot';
function makeUser(pFlags = {}) {
    return {
        _: 'user',
        pFlags: Object.assign({ bot: true }, pFlags)
    };
}
describe('canReportBot', () => {
    it('allows ordinary bots', () => {
        expect(canReportBot(1, makeUser())).toBe(true);
    });
    it('rejects support bots', () => {
        expect(canReportBot(1, makeUser({ support: true }))).toBe(false);
    });
    it('rejects the verification codes bot', () => {
        expect(canReportBot(VERIFICATION_CODES_BOT_ID, makeUser())).toBe(false);
    });
    it('rejects regular users', () => {
        expect(canReportBot(1, { _: 'user', pFlags: {} })).toBe(false);
    });
});
