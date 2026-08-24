// import { IS_WEB_WORKER } from "@helpers/context";
export default function readBlobAs(blob, method) {
    // const perf = performance.now();
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.addEventListener('loadend', (e) => {
            // console.log(`readBlobAs [${id}] ${method} time ${performance.now() - perf}`);
            resolve(e.target.result);
        });
        reader[method](blob);
    });
}
