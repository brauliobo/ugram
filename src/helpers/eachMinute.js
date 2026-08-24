import eachTimeout from '@helpers/eachTimeout';
// It's better to use timeout instead of interval, because interval can be corrupted
export default function eachMinute(callback, runFirst) {
    return eachTimeout(callback, () => (60 - new Date().getSeconds()) * 1000, runFirst);
}
