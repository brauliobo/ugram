var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { MOUNT_CLASS_TO } from '@config/debug';
import IS_OPUS_SUPPORTED from '@environment/opusSupport';
import { IS_SAFARI } from '@environment/userAgent';
import { logger, LogTypes } from '@lib/logger';
export class OpusDecodeController {
    constructor() {
        this.sampleRate = 48000;
        this.tasks = [];
        this.keepAlive = false;
        this.log = logger('OPUS', LogTypes.Error);
    }
    isPlaySupported() {
        return IS_OPUS_SUPPORTED;
    }
    loadWavWorker() {
        if (this.wavWorker)
            return;
        this.wavWorker = new Worker('waveWorker.min.js');
        this.wavWorker.addEventListener('message', (e) => {
            const data = e.data;
            this.log('[WAV] got message:', data);
            if (data && data.page) {
                const bytes = data.page;
                this.onTaskEnd(this.tasks.shift(), bytes);
            }
        });
    }
    loadWorker() {
        if (this.worker)
            return;
        this.worker = new Worker('decoderWorker.min.js');
        this.worker.addEventListener('message', (e) => {
            const data = e.data;
            this.log('[DECODER] got message', data);
            if (data.type === 'done') {
                // this.log('[DECODER] send done to wav');
                this.wavWorker.postMessage({ command: 'done' });
                if (data.waveform) {
                    this.tasks[0].waveform = data.waveform;
                }
            }
            else { // e.data contains decoded buffers as float32 values
                // this.log('[DECODER] send encode to wav');
                this.wavWorker.postMessage({
                    command: 'encode',
                    buffers: e.data
                }, IS_SAFARI ? undefined : data.map((typedArray) => typedArray.buffer));
            }
        });
    }
    setKeepAlive(keepAlive) {
        this.keepAlive = keepAlive;
        if (this.keepAlive) {
            this.loadWorker();
            this.loadWavWorker();
        }
        else if (!this.tasks.length) {
            this.terminateWorkers();
        }
    }
    onTaskEnd(task, result) {
        if (!result) {
            task.callback.reject('timeout');
        }
        else {
            clearTimeout(task.timeout);
            task.callback.resolve({ bytes: result, waveform: task.waveform });
        }
        if (this.tasks.length) {
            this.executeNewTask(this.tasks[0]);
        }
        this.terminateWorkers();
    }
    terminateWorkers(kill = false) {
        if ((this.keepAlive || this.tasks.length) && !kill)
            return;
        if (this.worker) {
            this.worker.terminate();
            this.worker = null;
        }
        if (this.wavWorker) {
            this.wavWorker.terminate();
            this.wavWorker = null;
        }
    }
    executeNewTask(task) {
        this.worker.postMessage({
            command: 'init',
            decoderSampleRate: this.sampleRate,
            outputBufferSampleRate: this.sampleRate
        });
        this.wavWorker.postMessage({
            command: 'init',
            wavBitDepth: 16,
            wavSampleRate: this.sampleRate
        });
        // console.log('sending command to worker:', task);
        // setTimeout(() => {
        this.log('[DECODER] send decode');
        this.worker.postMessage({
            command: 'decode',
            pages: task.pages,
            waveform: task.withWaveform
        }, IS_SAFARI ? undefined : [task.pages.buffer]);
        // }, 1e3);
        task.timeout = window.setTimeout(() => {
            this.log.error('decode timeout' /* , task */);
            this.terminateWorkers(true);
            if (this.tasks.length) {
                this.loadWorker();
                this.loadWavWorker();
            }
            this.onTaskEnd(this.tasks.shift());
        }, 10e3);
    }
    pushDecodeTask(pages, withWaveform) {
        return new Promise((resolve, reject) => {
            const task = {
                pages,
                withWaveform,
                callback: { resolve, reject },
                timeout: 0
            };
            this.loadWorker();
            this.loadWavWorker();
            if (this.tasks.push(task) === 1) {
                this.executeNewTask(task);
            }
        });
    }
    decode(typedArray_1) {
        return __awaiter(this, arguments, void 0, function* (typedArray, withWaveform = false) {
            return this.pushDecodeTask(typedArray, withWaveform).then((result) => {
                const dataBlob = new Blob([result.bytes], { type: 'audio/wav' });
                return {
                    blob: dataBlob,
                    waveform: result.waveform
                };
            });
        });
    }
}
const opusDecodeController = new OpusDecodeController();
MOUNT_CLASS_TO.opusDecodeController = opusDecodeController;
export default opusDecodeController;
