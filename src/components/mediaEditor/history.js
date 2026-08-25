export var HistoryItem;
(function(HistoryItem) {
  HistoryItem.RemoveArrayItem = 'SSBiZWxpZXZlIEkgY2FuIGZseSwgSSBiZWxpZXZlIEkgY2FuIHRvdWNoIHRoZSBza3kh'; // Symbol('Remove'); Symbol cannot be structuredClone :(
})(HistoryItem || (HistoryItem = {}));

export function pushMediaStateHistory(mediaState, item) {
  mediaState.history.push(item);
  if(mediaState.redoHistory.length) mediaState.redoHistory.splice(0, Infinity);
}

export function updateMediaStateClone(mediaStateClone, callback) {
  callback(mediaStateClone);
}

export function applyMediaStateHistoryItem(mediaState, item) {
  const path = [...item.path].reverse();
  if(!path.length) return false;

  let object = mediaState;
  while(path.length > 1) object = object[path.pop()];

  let key = path.pop();
  if(object instanceof Array) {
    if(item.findBy) key = object.findIndex(value => value?.id === item.findBy.id);
    if(key === -1) key = object.length;

    if(item.newValue === HistoryItem.RemoveArrayItem) object.splice(key, 0, item.oldValue);
    else if(item.oldValue === HistoryItem.RemoveArrayItem) object.splice(key, 1);
    else object[key] = item.oldValue;
  } else {
    object[key] = item.oldValue;
  }

  return true;
}

export function moveMediaStateHistory(mediaState, historyKey, otherHistoryKey) {
  const item = mediaState[historyKey].pop();
  if(!item) return false;

  mediaState[otherHistoryKey].push({
    ...item,
    path: item.path,
    newValue: item.oldValue,
    oldValue: item.newValue
  });
  applyMediaStateHistoryItem(mediaState, item);
  return true;
}
