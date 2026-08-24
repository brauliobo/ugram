export default function safeAssign(object, fromObject) {
    if (fromObject) {
        for (const i in fromObject) {
            if (fromObject[i] !== undefined) {
                // @ts-ignore
                object[i] = fromObject[i];
            }
        }
    }
    return object;
}
