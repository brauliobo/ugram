export function getValidatedAccount(input) {
    input = parseInt((input || '1') + '');
    return (input <= 4 && input >= 1 ? input : 1);
}
