import { recordPromise } from '@helpers/recordPromise';
export default async function namedPromises(promises, log) {
    //
    const result = {};
    await Promise.all(Object.entries(promises).map(async ([name, promise]) => {
        log && recordPromise(promise, name, log);
        result[name] = await promise;
    }));
    return result;
}
