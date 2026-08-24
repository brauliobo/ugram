import getPollCountryName from '@helpers/getPollCountryName';
import { join } from '@lib/langPack';
export function getPollVoteRestrictionDisplayState(activeRestriction, hideResults) {
    return {
        forceResults: !!activeRestriction && !hideResults,
        showVotersCount: !!activeRestriction
    };
}
export function getPollVoteRestrictionText(poll, restriction, peerName) {
    var _a;
    if (restriction === 'subscribersOnly') {
        return peerName ? {
            langPackKey: 'Poll.VoteRestricted.SubscribersChannel',
            langPackArguments: [peerName]
        } : {
            langPackKey: 'Poll.VoteRestricted.Subscribers'
        };
    }
    if (restriction === 'subscribersJoinedTooRecently') {
        return { langPackKey: 'Poll.VoteRestricted.SubscribersRecent' };
    }
    const countries = (_a = poll.countries_iso2) === null || _a === void 0 ? void 0 : _a.map(getPollCountryName).filter(Boolean);
    return (countries === null || countries === void 0 ? void 0 : countries.length) ? {
        langPackKey: 'Poll.VoteRestricted.CountriesList',
        langPackArguments: [join(countries, true, true)]
    } : {
        langPackKey: 'Poll.VoteRestricted.Countries'
    };
}
