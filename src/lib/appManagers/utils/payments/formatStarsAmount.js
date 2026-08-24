import isObject from '@helpers/object/isObject';
export default function formatStarsAmount(amount, ton) {
    if (isObject(amount)) {
        if ('nanos' in amount) {
            return (+amount.amount + +amount.nanos / 1e9);
        }
        else {
            return +amount.amount / 1e9;
        }
    }
    const nanos = +amount % 1 * 1e9;
    if (ton) {
        const starsAmount = {
            _: 'starsTonAmount',
            amount: nanos
        };
        return starsAmount;
    }
    const starsAmount = {
        _: 'starsAmount',
        amount: Math.abs(+amount | 0),
        nanos
    };
    return starsAmount;
}
