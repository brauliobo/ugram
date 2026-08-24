export default function findAndSpliceAll(array, verify) {
    const out = [];
    let idx = -1;
    while ((idx = array.findIndex(verify)) !== -1) {
        out.push(array.splice(idx, 1)[0]);
    }
    return out;
}
