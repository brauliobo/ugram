import backend from '@backend';
import getPollCountryName from '@helpers/getPollCountryName';
import { join } from '@lib/langPack';
export function getPollVoteRestrictionDisplayState(activeRestriction, hideResults) {
    return {
        forceResults: !!activeRestriction && !hideResults,
        showVotersCount: !!activeRestriction
    };
}
export function getPollVoteRestrictionText(poll, restriction, peerName) {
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
    const countries = backend.model.poll.allowedCountries(poll).map(getPollCountryName).filter(Boolean);
    return countries.length ? {
        langPackKey: 'Poll.VoteRestricted.CountriesList',
        langPackArguments: [join(countries, true, true)]
    } : {
        langPackKey: 'Poll.VoteRestricted.Countries'
    };
}
