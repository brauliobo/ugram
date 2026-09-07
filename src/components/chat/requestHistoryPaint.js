export function paintHistoryResult(local, revalidate) {
  if(local) {
    void revalidate?.(true);
    return {cached: true, result: Promise.resolve(local)};
  }
  return {cached: false, result: Promise.resolve(revalidate?.(false))};
}

export function paintScheduledHistory(mids, revalidate) {
  if(mids?.length) {
    void revalidate?.();
    return {
      cached: true,
      result: Promise.resolve({
        count: mids.length,
        history: mids.slice().reverse(),
        isEnd: {both: true, bottom: true, top: true}
      })
    };
  }
  return {
    cached: false,
    result: Promise.resolve(revalidate()).then((next) => {
      const ids = next || [];
      return {
        count: ids.length,
        history: ids.slice().reverse(),
        isEnd: {both: true, bottom: true, top: true}
      };
    })
  };
}
