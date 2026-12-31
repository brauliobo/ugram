import {MAX_ACCOUNTS} from '@lib/accounts/constants';
import {getLocalCacheDb} from '@/ugram/storage/localCacheDb';
import {setLocalCacheWorkerProvider} from '@/ugram/storage/localCacheWorkerClient';
import {telegramRecordCodec} from '@/backends/telegram/storage/recordCodec';

export default function createTelegramLocalCaches() {
  for(let accountNumber = 1; accountNumber <= MAX_ACCOUNTS; ++accountNumber) {
    getLocalCacheDb(accountNumber, {codec: telegramRecordCodec});
    setLocalCacheWorkerProvider(accountNumber, 'telegram');
  }
}
