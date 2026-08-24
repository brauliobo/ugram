import { createMemo } from 'solid-js';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { calculateStarsCommissionAndWithdrawalPrice } from '@components/vueTabs/privacyMessagesModel';
const useStarsCommissionAndWithdrawalPrice = (stars, { commissionKey = 'stars_paid_message_commission_permille', withdrawRateKey = 'stars_usd_withdraw_rate_x1000' } = {}) => {
    const { useAppConfig } = useHotReloadGuard();
    const appConfig = useAppConfig();
    const price = createMemo(() => calculateStarsCommissionAndWithdrawalPrice(stars(), appConfig, {
        commissionKey,
        withdrawRateKey
    }));
    const commissionPercents = createMemo(() => price().commissionPercents);
    const willReceiveDollars = createMemo(() => price().willReceiveDollars);
    return {
        commissionPercents,
        willReceiveDollars
    };
};
export default useStarsCommissionAndWithdrawalPrice;
