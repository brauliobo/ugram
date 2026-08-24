import { batch, createMemo, createReaction, createRoot, createSignal, onCleanup } from 'solid-js';
import useDynamicCachedValue from '@helpers/solid/useDynamicCachedValue';
import rootScope from '@lib/rootScope';
import formatStarsAmount from '@appManagers/utils/payments/formatStarsAmount';
import bigInt from 'big-integer';
const [stars, setStars] = createSignal();
const [reservedStars, setReservedStars] = createSignal(0);
const [tonBalance, setTonBalance] = createSignal();
const [reservedTonBalance, setReservedTonBalance] = createSignal(0);
const [hasTonTransactions, setHasTonTransactions] = createSignal(false);
const fetchStars = () => rootScope.managers.appPaymentsManager.getStarsStatus(true).then((starsStatus) => setStars(formatStarsAmount(starsStatus.balance)));
const fetchTonBalance = () => rootScope.managers.appPaymentsManager.getStarsStatusTon(true).then((starsStatus) => {
    batch(() => {
        setTonBalance(starsStatus.balance.amount);
        setHasTonTransactions((hasTransactions) => { var _a; return hasTransactions || !!((_a = starsStatus.history) === null || _a === void 0 ? void 0 : _a.length); });
    });
});
export function prefetchStars(middleware) {
    return createRoot((dispose) => {
        middleware.onClean(dispose);
        const stars = useStars();
        if (stars() !== undefined) {
            return stars();
        }
        return new Promise((resolve) => {
            createReaction(() => resolve(stars()))(stars);
        });
    });
}
export { hasTonTransactions, setReservedStars };
let cached;
let cachedTon;
function _useStars(ton) {
    if (ton && cachedTon) {
        return cachedTon;
    }
    else if (!ton && cached) {
        return cached;
    }
    return useDynamicCachedValue(() => _useStars.name + (ton ? 'ton' : ''), () => {
        (ton ? fetchTonBalance : fetchStars)();
        const handler = ({ balance, fulfilledReservedStars, ton }) => {
            batch(() => {
                (ton ? setTonBalance : setStars)(balance);
                if (ton)
                    setHasTonTransactions(true);
                if (fulfilledReservedStars)
                    (ton ? setReservedTonBalance : setReservedStars)(prev => Math.max(0, prev - fulfilledReservedStars));
            });
        };
        rootScope.addEventListener('stars_balance', handler);
        // const interval = setInterval(() => {
        //   fetchStars();
        // }, 60e3);
        onCleanup(() => {
            // clearInterval(interval);
            rootScope.removeEventListener('stars_balance', handler);
        });
        // return stars;
        return createMemo(() => {
            if (ton) {
                return bigInt(tonBalance()).minus(reservedTonBalance()).toString();
            }
            return +stars() - +reservedStars();
        });
    })();
}
// * cache once and for all
export default function useStars(ton = false) {
    if (ton) {
        return cachedTon !== null && cachedTon !== void 0 ? cachedTon : (cachedTon = createRoot(() => _useStars(ton)));
    }
    return cached !== null && cached !== void 0 ? cached : (cached = createRoot(() => _useStars(ton)));
}
