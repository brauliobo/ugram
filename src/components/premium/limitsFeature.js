var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import LimitLine from '@components/limit';
import { _i18n } from '@lib/langPack';
export default class LimitsFeature {
    construct(options) {
        return __awaiter(this, void 0, void 0, function* () {
            this.limits = document.createElement('div');
            this.limits.classList.add('limits-list');
            const promises = options.limits.map((limit, index) => __awaiter(this, void 0, void 0, function* () {
                const [free, premium] = limit.limitType ? yield Promise.all([
                    options.managers.apiManager.getLimit(limit.limitType, false),
                    options.managers.apiManager.getLimit(limit.limitType, true)
                ]) : [];
                const limitTextContainer = document.createElement('div');
                limitTextContainer.classList.add('limit-text-container');
                if (!index) {
                    limitTextContainer.classList.add('no-margin');
                }
                const limitContainer = document.createElement('div');
                limitContainer.classList.add('limit');
                const limitTitle = document.createElement('div');
                limitTitle.classList.add('limit-title');
                _i18n(limitTitle, limit.titleLangKey, limit.titleLangArgs);
                const limitSubtitle = document.createElement('div');
                limitSubtitle.classList.add('limit-subtitle');
                _i18n(limitSubtitle, limit.subtitleLangKey, limit.subtitleLangArgs);
                const limitLine = new LimitLine({
                    limitFree: free !== null && free !== void 0 ? free : limit.free,
                    limitPremium: premium !== null && premium !== void 0 ? premium : limit.premium,
                    color: limit.backgroundColor
                });
                limitTextContainer.append(limitTitle, limitSubtitle);
                limitContainer.append(limitTextContainer, limitLine.container);
                return limitContainer;
            }));
            const containers = yield Promise.all(promises);
            this.limits.append(...containers);
            return this.limits;
        });
    }
}
