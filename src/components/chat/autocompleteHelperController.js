import { getMiddleware } from '@helpers/middleware';
export default class AutocompleteHelperController {
    constructor() {
        this.helpers = new Set();
        this.middleware = getMiddleware();
    }
    /* private tempId = 0;
  
    public incrementToggleCount() {
      return ++this.tempId;
    }
  
    public getToggleCount() {
      return this.tempId;
    } */
    toggleListNavigation(enabled) {
        for (const helper of this.helpers) {
            helper.toggleListNavigation(enabled);
        }
    }
    destroy() {
        this.middleware.destroy();
        this.hideOtherHelpers();
    }
    getMiddleware() {
        this.middleware.clean();
        return this.middleware.get();
    }
    addHelper(helper) {
        this.helpers.add(helper);
    }
    hideOtherHelpers(preserveHelpers, skipAnimation = false) {
        this.helpers.forEach((helper) => {
            if (!(preserveHelpers === null || preserveHelpers === void 0 ? void 0 : preserveHelpers.has(helper))) {
                helper.toggle(true, true, skipAnimation);
            }
        });
        if (!(preserveHelpers === null || preserveHelpers === void 0 ? void 0 : preserveHelpers.size)) {
            this.middleware.clean();
        }
    }
}
