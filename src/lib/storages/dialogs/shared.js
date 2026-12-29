export var FilterType;
(function(FilterType) {
  FilterType[FilterType['Folder'] = 0] = 'Folder';
  FilterType[FilterType['Forum'] = 1] = 'Forum';
  FilterType[FilterType['Saved'] = 2] = 'Saved';
})(FilterType || (FilterType = {}));

export const GLOBAL_FOLDER_ID = undefined;

export function toggleSetMembership(set, key, present) {
  if(present) {
    if(!set.has(key)) {
      set.add(key);
      return true;
    }
    return false;
  }
  return set.delete(key);
}

export function getStorageAccountNumber(storage) {
  return typeof storage.getAccountNumber === 'function' ? storage.getAccountNumber() : undefined;
}
