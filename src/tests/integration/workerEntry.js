export {connectInProcessTab} from '@lib/mainWorker/index.worker';
export {default as cryptoPort} from '@lib/crypto/cryptoMessagePort';
import '@lib/crypto/crypto.worker';
export {handleLocalCacheWorkerMessage} from '@/ugram/storage/localCache.worker';
export {installTransport} from '../telegramApi/transport';
export {seedAccount} from '../telegramApi/seed';
