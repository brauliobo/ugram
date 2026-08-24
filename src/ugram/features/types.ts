import type {UgramSettings} from '@config/state';

export type UgramPolicy = {
  suppressReadReceipts?: boolean,
  suppressReadMetrics?:  boolean,
  suppressMessageViews?: boolean,
  suppressStoryViews?:   boolean,
  suppressTyping?:       boolean,
  suppressOnline?:       boolean
};

export type UgramFeature = {
  id: string,
  getPolicy?: (settings: UgramSettings) => UgramPolicy
};
