import {createManagerService} from '../transport';

export const monoforumsBindings = Object.freeze({
  getDialogByParent: ['monoforumDialogsStorage', 'getDialogByParent'],
  getDialogs: ['monoforumDialogsStorage', 'getDialogs', ({cursor, ...rest}) => [{...rest, offsetIndex: cursor}]]
});

export function createMonoforumsService(context) {
  return createManagerService(monoforumsBindings, context);
}
