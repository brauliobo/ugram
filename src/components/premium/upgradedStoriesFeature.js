import backend from '@backend';
import Row from '@components/row';
import { avatarNew } from '@components/avatarNew';
export default class UpgradedStoriesFeature {
    constructor(options) {
        this.avatar = avatarNew({
            middleware: options.middleware,
            size: 84,
            isBig: true,
            withStories: true,
            peerId: backend.session.peekMyId()
        });
        const features = document.createElement('div');
        features.classList.add('story-features-list');
        this.features = features;
        options.features.forEach((f) => {
            const feature = document.createElement('div');
            feature.classList.add('story-feature');
            const row = new Row({
                titleLangKey: f.titleLangKey,
                titleLangArgs: f.titleLangArgs,
                subtitleLangKey: f.subtitleLangKey,
                subtitleLangArgs: f.subtitleLangArgs,
                icon: f.icon,
                iconClasses: ['row-icon-custom-color'],
                clickable: false
            });
            row.container.style.setProperty('--custom-icon-color', f.iconColor);
            feature.append(row.container);
            features.append(feature);
        });
    }
}
