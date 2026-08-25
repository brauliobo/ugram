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
