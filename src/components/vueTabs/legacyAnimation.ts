import type {LottieOptions} from '@lib/lottie/lottiePlayer';
import type LottiePlayer from '@lib/lottie/lottiePlayer';
import lottieLoader from '@lib/lottie/lottieLoader';

export type LegacyAnimationFactory = (
  options: Omit<LottieOptions, 'animationData'>
) => MaybePromise<LottiePlayer>;

export type LegacyAnimationData = MaybePromise<LegacyAnimationFactory>;

export async function mountLegacyAnimation(options: {
  animationData?: LegacyAnimationData,
  container: HTMLElement,
  isDisposed: () => boolean,
  loop: boolean,
  autoplay: boolean,
  width: number,
  height: number
}) {
  if(!options.animationData) return;

  const createAnimation = await options.animationData;
  if(options.isDisposed()) return;

  const player = await createAnimation({
    container: options.container,
    loop: options.loop,
    autoplay: options.autoplay,
    width: options.width,
    height: options.height
  });
  if(options.isDisposed()) {
    player.remove();
    return;
  }

  try {
    await lottieLoader.waitForFirstFrame(player);
  } catch(error) {
    player.remove();
    throw error;
  }

  if(options.isDisposed()) {
    player.remove();
    return;
  }

  return () => player.remove();
}
