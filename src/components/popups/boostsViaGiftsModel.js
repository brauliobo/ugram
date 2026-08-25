export function groupedDurationOptions(options, count) {
  const periods = new Map();
  for(const option of options) {
    if(periods.has(option.months)) continue;
    const sorted = options.filter((item) => item.months === option.months).sort((a, b) => a.users - b.users);
    const index = sorted.findIndex((item) => item.users >= count);
    periods.set(option.months, sorted[index] || sorted[sorted.length - 1]);
  }
  return [...periods.values()].sort((a, b) => b.months - a.months);
}
