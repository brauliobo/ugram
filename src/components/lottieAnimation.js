export default function LottieAnimation(inProps = {}) {
  const props = {size: 100, ...inProps};
  const element = document.createElement('div');
  if(props.class) element.className = props.class;
  element.style.setProperty('--size', `${props.size}px`);
  let animationPromise;
  let disposed = false;

  const loadAnimation = () => {
    if(disposed) return;
    if(props.needRaf && !element.isConnected) {
      requestAnimationFrame(loadAnimation);
      return;
    }
    animationPromise = props.lottieLoader?.loadAnimationAsAsset({
      container: element,
      loop: false,
      autoplay: true,
      width: props.size,
      height: props.size,
      group: 'none',
      ...props.lottieOptions
    }, props.name);
    props.onPromise?.(animationPromise);
  };

  if(props.restartOnClick) {
    element.addEventListener('click', () => animationPromise?.then((animation) => animation?.playOrRestart()));
  }
  if(props.needRaf) requestAnimationFrame(loadAnimation);
  else loadAnimation();

  element.dispose = () => {
    disposed = true;
    animationPromise?.then((animation) => animation?.remove());
  };
  return element;
}
