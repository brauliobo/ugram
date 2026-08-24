export default function limitSymbols(str, length, limitFrom = length + 10) {
    str = str.trim();
    if (str.length > limitFrom) {
        str = str.slice(0, length) /* .replace(/\s*$/, '') */ + '...';
    }
    return str;
}
