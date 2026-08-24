export default function callbackify(smth, callback) {
    if (smth instanceof Promise) {
        // @ts-ignore
        return smth.then(callback);
    }
    else {
        return callback(smth);
    }
}
