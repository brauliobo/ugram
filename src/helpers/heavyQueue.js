import deferredPromise from '@helpers/cancellablePromise';
import { getHeavyAnimationPromise } from '@hooks/useHeavyAnimationCheck';
import { fastRaf } from '@helpers/schedulers';
const heavyQueue = [];
let processingQueue = false;
export default function addHeavyTask(queue, method = 'push') {
    if (!queue.items.length) {
        return Promise.resolve([]);
    }
    const promise = queue.promise = deferredPromise();
    heavyQueue[method](queue);
    processHeavyQueue();
    return promise;
}
function processHeavyQueue() {
    if (!processingQueue) {
        const queue = heavyQueue.shift();
        timedChunk(queue).finally(() => {
            processingQueue = false;
            if (heavyQueue.length) {
                processHeavyQueue();
            }
        });
    }
}
function timedChunk(queue) {
    if (!queue.items.length) {
        queue.promise.resolve([]);
        return Promise.resolve([]);
    }
    const todo = queue.items.slice();
    const results = [];
    return new Promise((resolve, reject) => {
        const f = async () => {
            const start = performance.now();
            do {
                await getHeavyAnimationPromise();
                const possiblePromise = queue.process.apply(queue.context, todo.shift());
                let realResult;
                // @ts-ignore
                if (possiblePromise instanceof Promise) {
                    try {
                        realResult = await possiblePromise;
                    }
                    catch (err) {
                        reject(err);
                        return;
                    }
                }
                else {
                    realResult = possiblePromise;
                }
                results.push(realResult);
            } while (todo.length > 0 && (performance.now() - start) < 6);
            if (todo.length > 0) {
                fastRaf(f);
                // setTimeout(f, 25);
            }
            else {
                resolve(results);
            }
        };
        fastRaf(f);
        // setTimeout(f, 25);
    }).then(queue.promise.resolve.bind(queue.promise), queue.promise.reject.bind(queue.promise));
}
