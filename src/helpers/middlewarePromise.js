import makeError from '@helpers/makeError';
const error = makeError('MIDDLEWARE');
export default function middlewarePromise(middleware, throwWhat = error) {
    return (promise) => {
        if (!(promise instanceof Promise)) {
            if (promise instanceof Error) {
                throw promise;
            }
            else {
                return promise;
            }
        }
        return promise.then((result) => {
            if (!middleware()) {
                throw throwWhat;
            }
            return result;
        });
    };
}
