export function isRecordExpired(createdAt: number, retentionDays: number, now = Date.now()) {
  return retentionDays > 0 && now - createdAt > retentionDays * 86400000;
}
