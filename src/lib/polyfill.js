import bufferConcats from '@helpers/bytes/bufferConcats';
Uint8Array.prototype.concat = function (...args) {
    return bufferConcats(this, ...args);
};
/* Uint8Array.prototype.toString = function() {
  return String.fromCharCode.apply(null, [...this]);
}; */
Uint8Array.prototype.toJSON = function () {
    return [...this];
    // return {type: 'bytes', value: [...this]};
};
Promise.prototype.finally = Promise.prototype.finally || function (fn) {
    const onFinally = (callback) => Promise.resolve(fn()).then(callback);
    return this.then((result) => onFinally(() => result), (reason) => onFinally(() => Promise.reject(reason)));
};
