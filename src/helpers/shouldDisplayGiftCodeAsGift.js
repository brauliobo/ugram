import backend from '@backend';
export default function shouldDisplayGiftCodeAsGift(action) {
    if (backend.model.gift.isCheckedGiftCode(action)) {
        return !backend.model.gift.checkedCodeDetails(action)?.fromPeerId;
    }
    return (action.amount || backend.model.message.actionDetails(action)?.cryptoAmount) !== undefined;
}
