import { createRenderEffect, mergeProps, onCleanup } from 'solid-js';
const LottieAnimation = (inProps) => {
    const props = mergeProps({ size: 100 }, inProps);
    let animationPromise;
    const div = (<div classList={{
            [props.class]: !!props.class
        }} style={{
            '--size': props.size + 'px'
        }} onClick={() => {
            if (!props.restartOnClick)
                return;
            animationPromise === null || animationPromise === void 0 ? void 0 : animationPromise.then((animation) => {
                animation.playOrRestart();
            });
        }}/>);
    let cleanup = false;
    function loadAnimation() {
        var _a;
        if (props.needRaf && !div.isConnected && !cleanup) {
            requestAnimationFrame(loadAnimation);
            return;
        }
        animationPromise = props.lottieLoader.loadAnimationAsAsset(Object.assign({ container: div, loop: false, autoplay: true, width: props.size, height: props.size, group: 'none' }, props.lottieOptions), props.name);
        (_a = props.onPromise) === null || _a === void 0 ? void 0 : _a.call(props, animationPromise);
    }
    createRenderEffect(loadAnimation);
    onCleanup(() => {
        cleanup = true;
        animationPromise === null || animationPromise === void 0 ? void 0 : animationPromise.then((animation) => {
            animation.remove();
        });
    });
    return div;
};
export default LottieAnimation;
