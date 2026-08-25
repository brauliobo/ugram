import {WebAppPermissionController} from './webAppPermission';

export default class PopupWebAppLocationAccess extends WebAppPermissionController {
  constructor(options = {}) {
    super(options, 'location');
  }
}
