export default async function modifyAckedResult(acked) {
    return {
        cached: acked.cached,
        result: acked.cached ? await acked.result : acked.result
    };
}
export function modifyAckedPromise(promise) {
    return promise.then(modifyAckedResult);
}
