export default function convertInputKeyToKey(inputKey) {
    const str = inputKey.replace('input', '');
    return (str[0].toLowerCase() + str.slice(1));
}
