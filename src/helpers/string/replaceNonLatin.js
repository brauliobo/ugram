export default function replaceNonLatin(str) {
    return str.replace(/[^A-Za-z0-9]/g, '');
}
