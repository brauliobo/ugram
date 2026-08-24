export default function getFwdFromName(fwdFrom) {
    return fwdFrom && (fwdFrom.saved_from_name || fwdFrom.from_name);
}
