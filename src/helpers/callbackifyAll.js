export default function callbackifyAll(values, callback) {
    if (values.some((value) => value instanceof Promise)) {
        return Promise.all(values).then(callback);
    }
    else {
        return callback(values);
    }
}
