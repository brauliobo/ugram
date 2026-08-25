export default async function filterAsync(arr, callback) {
    const promises = arr.map(async (item, idx, arr) => {
        if (await callback(item, idx, arr)) {
            return item;
        }
    });
    return (await Promise.all(promises)).filter(Boolean);
}
