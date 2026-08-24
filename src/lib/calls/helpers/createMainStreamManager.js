var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { GROUP_CALL_AMPLITUDE_ANALYSE_INTERVAL_MS } from '@lib/calls/constants';
import StreamManager from '@lib/calls/streamManager';
import getAudioConstraints from '@lib/calls/helpers/getAudioConstraints';
import getStream from '@lib/calls/helpers/getStream';
import getVideoConstraints from '@lib/calls/helpers/getVideoConstraints';
import { logger } from '@lib/logger';
const log = logger('GROUP-CALL');
export default function createMainStreamManager(muted, joinVideo) {
    return __awaiter(this, void 0, void 0, function* () {
        const constraints = {
            audio: getAudioConstraints(),
            video: joinVideo && getVideoConstraints()
        };
        const streamManager = new StreamManager(GROUP_CALL_AMPLITUDE_ANALYSE_INTERVAL_MS);
        try {
            const stream = yield getStream(constraints, muted);
            streamManager.addStream(stream, 'input');
        }
        catch (err) {
            log.error('joinGroupCall getStream error', err, constraints);
            streamManager.inputStream = new MediaStream();
        }
        return streamManager;
    });
}
