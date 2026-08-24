import type {TextWithEntities} from '@layer';
import type {StoredFolder} from '@stores/folders';

export type FolderItemPayload = Partial<StoredFolder> & {
  icon: Icon,
  iconDocId?: DocId,
  emojiIcon?: string,
  dontAnimate?: boolean,
  name?: string,
  title?: TextWithEntities.textWithEntities
};
