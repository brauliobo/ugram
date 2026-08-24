import type {MyDialogFilter} from '@lib/storages/filters';

export const UGRAM_LOCAL_FILTER_ID_START = 10000;

export type UgramLocalDialogFilter = MyDialogFilter & {
  ugramLocal?: true
};

export function isUgramLocalFilterId(id: number) {
  return id >= UGRAM_LOCAL_FILTER_ID_START;
}

export function isUgramLocalFilter(filter: Pick<MyDialogFilter, 'id'>) {
  return isUgramLocalFilterId(filter.id);
}

export function markUgramLocalFilter(filter: MyDialogFilter): UgramLocalDialogFilter {
  return Object.assign(filter, {ugramLocal: true as const});
}

export function getNextUgramLocalFilterId(filters: Pick<MyDialogFilter, 'id'>[]) {
  return Math.max(UGRAM_LOCAL_FILTER_ID_START - 1, ...filters.map((filter) => filter.id)) + 1;
}
