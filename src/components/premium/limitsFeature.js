import LimitLine from '@components/limit';
import { _i18n } from '@lib/langPack';
import backend from '@backend';
export default class LimitsFeature {
    async construct(options) {
            this.limits = document.createElement('div');
            this.limits.classList.add('limits-list');
            const [defaultLimits, premiumLimits] = await Promise.all([
                backend.session.getLimits({premium: false}),
                backend.session.getLimits({premium: true})
            ]);
            const promises = options.limits.map(async(limit, index) => {
                const free = limit.limitKey ? defaultLimits?.[limit.limitKey] : undefined;
                const premium = limit.limitKey ? premiumLimits?.[limit.limitKey] : undefined;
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
            });
            const containers = await Promise.all(promises);
            this.limits.append(...containers);
            return this.limits;
        }
}
