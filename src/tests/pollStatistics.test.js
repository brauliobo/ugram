import '@helpers/peerIdPolyfill';
import { canViewPollStatistics } from '@components/chat/bubbleParts/pollMessageContent/pollStatistics';
describe('poll statistics', () => {
    test('allows server-enabled forwarded polls only on regular message surfaces', () => {
        const forwardedPoll = {
            _: 'message',
            mid: 10,
            pFlags: {},
            fwd_from: { _: 'messageFwdHeader', date: 1 },
            media: {
                _: 'messageMediaPoll',
                results: { pFlags: { can_view_stats: true } }
            }
        };
        expect(canViewPollStatistics(forwardedPoll)).toBe(true);
        expect(canViewPollStatistics(forwardedPoll, false)).toBe(false);
        expect(canViewPollStatistics(Object.assign(Object.assign({}, forwardedPoll), { pFlags: { is_scheduled: true } }))).toBe(false);
        expect(canViewPollStatistics(Object.assign(Object.assign({}, forwardedPoll), { pFlags: { is_outgoing: true } }))).toBe(false);
    });
});
