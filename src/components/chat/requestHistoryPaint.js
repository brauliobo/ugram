function getHistoryIds(result) {
  const list = result?.history || result?.messages;
  if(!Array.isArray(list)) return [];
  return list.map((item) => typeof item === 'object' && item !== null ? (item.mid ?? item.id) : item);
}

export function diffNewHistoryIds(local, fresh) {
  const freshIds = getHistoryIds(fresh);
  if(!freshIds.length) return [];
  const localSet = new Set(getHistoryIds(local));
  return freshIds.filter((id) => !localSet.has(id));
}

export function haveSameHistoryHead(local, fresh) {
  return diffNewHistoryIds(local, fresh).length === 0;
}

export function paintHistoryResult(local, revalidate, onRevalidated) {
  if(local) {
    const revalidation = revalidate?.(true);
    if(onRevalidated && revalidation) {
      void Promise.resolve(revalidation).then((fresh) => {
        if(!fresh) return;
        const missingIds = diffNewHistoryIds(local, fresh);
        if(!missingIds.length) return;
        onRevalidated({...fresh, history: missingIds}, local);
      });
    }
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
