export function isRecordExpired(createdAt, retentionDays, now = Date.now()) {
    return retentionDays > 0 && now - createdAt > retentionDays * 86400000;
}
