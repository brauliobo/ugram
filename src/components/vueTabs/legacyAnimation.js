import lottieLoader from '@lib/lottie/lottieLoader';
export async function mountLegacyAnimation(options) {
        if (!options.animationData)
            return;
        const createAnimation = await options.animationData;
        if (options.isDisposed())
            return;
        const player = await createAnimation({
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
            await lottieLoader.waitForFirstFrame(player);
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
    }
