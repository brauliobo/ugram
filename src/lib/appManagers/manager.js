import { logger } from '@lib/logger';
export class AppManager {
    getAccountNumber() {
        return this.accountNumber;
    }
    createLogger(prefix, logTypes, ignoreDebugReset) {
        return logger(`ACC-${this.accountNumber}-${prefix}`, logTypes, ignoreDebugReset);
    }
    setManagersAndAccountNumber(managers, accountNumber) {
        var _a;
        Object.assign(this, Object.assign(Object.assign({}, managers), { accountNumber }));
        this.name = (_a = this.name) !== null && _a !== void 0 ? _a : '';
        this.log = this.createLogger(this.name, this.logTypes, this.logIgnoreDebugReset);
        // this.after();
    }
}
