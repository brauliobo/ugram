import {WebAppPermissionController} from './webAppPermission';

export default class PopupWebAppEmojiStatusAccess extends WebAppPermissionController {
  constructor(options = {}) {
    super(options, 'emoji');
  }
}
