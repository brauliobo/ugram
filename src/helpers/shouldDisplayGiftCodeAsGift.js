import backend from '@backend';
export default function shouldDisplayGiftCodeAsGift(action) {
    if (backend.model.gift.isCheckedGiftCode(action)) {
        return !action.from_id;
    }
    return (action.amount || action.crypto_amount) !== undefined;
}
