export default function findAndSplice(array, verify) {
    const index = array.findIndex(verify);
    return index !== -1 ? array.splice(index, 1)[0] : undefined;
}
;
