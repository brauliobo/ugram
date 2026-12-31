import backend from '@backend';
import {MediaKind} from '@backend/model';

export function canViewPollStatistics(message, isRegularSurface = true) {
    return backend.model.message.isRegular(message) &&
        backend.model.media.kind(message.media) === MediaKind.POLL &&
        backend.model.poll.canViewResultsStats(message.media.results) &&
        !backend.model.message.isOutgoing(message) &&
        backend.model.poll.isRegularPollMessage(message, isRegularSurface);
}
