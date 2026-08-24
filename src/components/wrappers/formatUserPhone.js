import { formatPhoneNumber } from '@helpers/formatPhoneNumber';
export default function formatUserPhone(phone) {
    return '+' + formatPhoneNumber(phone).formatted;
}
