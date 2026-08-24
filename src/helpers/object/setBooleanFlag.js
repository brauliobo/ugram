export default function setBooleanFlag(obj, key, value) {
    // @ts-ignore
    if (value)
        obj[key] = true;
    else
        delete obj[key];
}
