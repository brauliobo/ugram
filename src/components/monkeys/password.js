import lottieLoader from '@lib/lottie/lottieLoader';
export default class PasswordMonkey {
    constructor(passwordInputField, size) {
        this.passwordInputField = passwordInputField;
        this.size = size;
        this.needFrame = 0;
        this.removed = false;
        this.container = document.createElement('div');
        this.container.classList.add('media-sticker-wrapper');
    }
    removeAnimationWhenReady(animation) {
        if (!animation || animation.destroyed)
            return;
        const loadPromise = animation.loadPromise || Promise.resolve();
        void loadPromise.then(() => {
            if (!animation.destroyed)
                animation.remove();
        }).catch(() => {
            if (!animation.destroyed)
                animation.remove();
        });
    }
    load() {
        if (this.loadPromise)
            return this.loadPromise;
        return this.loadPromise = lottieLoader.loadAnimationAsAsset({
            container: this.container,
            loop: false,
            autoplay: false,
            width: this.size,
            height: this.size,
            noCache: true,
            group: 'none'
            // }, 'assets/img/TwoFactorSetupMonkeyClose.tgs').then((_animation) => {
        }, 'TwoFactorSetupMonkeyPeek').then((_animation) => {
            if (this.removed) {
                this.removeAnimationWhenReady(_animation);
                return;
            }
            // return;
            this.animation = _animation;
            this.animation.addEventListener('enterFrame', (currentFrame) => {
                // console.log('enterFrame', currentFrame, this.needFrame);
                if ((this.animation.direction === 1 && currentFrame >= this.needFrame) ||
                    (this.animation.direction === -1 && currentFrame <= this.needFrame)) {
                    this.animation.setSpeed(1);
                    this.animation.pause();
                }
            });
            this.passwordInputField.helpers.onVisibilityClickAdditional = () => {
                if (this.passwordInputField.helpers.passwordVisible) {
                    this.animation.setDirection(1);
                    this.animation.curFrame = 0;
                    this.needFrame = 16;
                    this.animation.play();
                }
                else {
                    this.animation.setDirection(-1);
                    this.animation.curFrame = 16;
                    this.needFrame = 0;
                    this.animation.play();
                }
            };
            return lottieLoader.waitForFirstFrame(_animation);
        });
    }
    remove() {
        this.removed = true;
        if (this.animation) {
            this.removeAnimationWhenReady(this.animation);
        }
    }
}
