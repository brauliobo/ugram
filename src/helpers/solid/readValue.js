export default function readValue(value) {
    return typeof (value) === 'function' ? value() : value;
}
