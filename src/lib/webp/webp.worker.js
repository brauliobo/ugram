import { webp2png } from '@lib/webp/webp';
const ctx = self;
const tasks = [];
// let isProcessing = false;
function finishTask() {
    // isProcessing = false;
    processTasks();
}
function processTasks() {
    // if(isProcessing) return;
    const task = tasks.shift();
    if (!task)
        return;
    // isProcessing = true;
    switch (task.type) {
        case 'convertWebp': {
            const { fileName, bytes } = task.payload;
            let convertedBytes;
            try {
                convertedBytes = webp2png(bytes).bytes;
            }
            catch (err) {
                console.error('Convert webp2png error:', err, 'payload:', task.payload);
            }
            ctx.postMessage({
                type: 'convertWebp',
                payload: {
                    fileName,
                    bytes: convertedBytes
                }
            });
            finishTask();
            break;
        }
        default:
            finishTask();
    }
}
function scheduleTask(task) {
    tasks.push(task);
    /* if(task.payload.fileName.indexOf('main-') === 0) {
      tasks.push(task);
    } else {
      tasks.unshift(task);
    } */
    processTasks();
}
ctx.addEventListener('message', (event) => {
    scheduleTask(event.data);
});
