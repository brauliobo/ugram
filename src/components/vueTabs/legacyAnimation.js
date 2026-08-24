var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import lottieLoader from '@lib/lottie/lottieLoader';
export function mountLegacyAnimation(options) {
    return __awaiter(this, void 0, void 0, function* () {
        if (!options.animationData)
            return;
        const createAnimation = yield options.animationData;
        if (options.isDisposed())
            return;
        const player = yield createAnimation({
            container: options.container,
            loop: options.loop,
            autoplay: options.autoplay,
            width: options.width,
            height: options.height
        });
        if (options.isDisposed()) {
            player.remove();
            return;
        }
        try {
            yield lottieLoader.waitForFirstFrame(player);
        }
        catch (error) {
            player.remove();
            throw error;
        }
        if (options.isDisposed()) {
            player.remove();
            return;
        }
        return () => player.remove();
    });
}
