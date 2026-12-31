import { animateValue, simpleEasing } from '@helpers/animateValue';
import createElementFromMarkup from '@helpers/createElementFromMarkup';
import anchorCallback from '@helpers/dom/anchorCallback';
import { lerp } from '@helpers/lerp';
import { doubleRaf } from '@helpers/schedulers';
import pause from '@helpers/schedulers/pause';
import { i18n } from '@lib/langPack';
import rootScope from '@lib/rootScope';
import appMediaPlaybackController from '@components/appMediaPlaybackController';
import Icon from '@components/icon';
import PopupPremium from '@components/popups/premium';
import { hideToast, toastNew } from '@components/toast';
import wrapDocument from '@components/wrappers/document';
import { SpinnerElement } from '@components/spinner';
import backend from '@backend';
const ANIMATION_TIME = 180;
export function wrapRoundVideoBubble({bubble, message, globalMediaDeferred, searchContext, middleware}) {
    const activeMiddleware = middleware || bubble.middlewareHelper?.get();
    const isAlive = () => !activeMiddleware || activeMiddleware();
    const content = bubble.querySelector('.bubble-content');
    const hasBesideButton = !!bubble.querySelector('.bubble-beside-button');
    const transcribe = document.createElement('div');
    transcribe.classList.add('bubble-beside-button', 'bubble-beside-button--transcribe', 'with-hover');
    hasBesideButton && transcribe.classList.add('bubble-beside-button--lifted');
    transcribe.append(Icon('transcribe'));
    content.append(transcribe);
    bubble.classList.add('with-beside-button');
    const mediaContainer = bubble.querySelector('.attachment.media-container');
    const audioMessageContainer = document.createElement('div');
    audioMessageContainer.append(createElementFromMarkup(`<span class="clearfix"></span>`));
    audioMessageContainer.classList.add('message');
    audioMessageContainer.style.display = 'none';
    content.append(audioMessageContainer);
    const videoSentTime = content.querySelector('.time');
    const audioSentTime = videoSentTime.cloneNode(true);
    audioSentTime.classList.remove('is-floating');
    const bubbleVideoClassNames = ['round', 'just-media'];
    const bubbleAudioClassNames = ['can-have-tail', 'voice-message'];
    const selectorsToHideWhenCollapsed = ['.bubble-name-chip-container', '.reply', '.bubble-name-forwarded'];
    const getBubblesContainer = () => bubble.closest('.bubbles');
    let hasAddedTranscription = false;
    let isTranscribeDisabled = false;
    let animatedCanvas;
    activeMiddleware?.onClean(() => {
        animatedCanvas?.remove();
        animatedCanvas = undefined;
    });
    async function drawCurrentFrame() {
        if(!isAlive() || !animatedCanvas)
            return;
        const currentFrameVideo = mediaContainer.querySelector('.media-video');
        const currentFrameCanvas = mediaContainer.querySelector('.video-round-canvas');
        const ctx = animatedCanvas.getContext('2d');
        const globalMedia = await globalMediaDeferred;
        if(!isAlive() || !animatedCanvas)
            return;
        if(appMediaPlaybackController.getPlayingMedia() === globalMedia) {
            ctx.drawImage(currentFrameCanvas, 0, 0, animatedCanvas.width, animatedCanvas.height); // In case the video is playing
        }
        else {
            ctx.drawImage(currentFrameVideo, 0, 0, animatedCanvas.width, animatedCanvas.height);
        }
    }
    function insideBubbleContainerCoords() {
        const bcr = getBubblesContainer().getBoundingClientRect();
        return {
            x: (value) => value - bcr.left,
            y: (value) => value - bcr.top
        };
    }
    async function hideAudio() {
        var _a;
        const coords = insideBubbleContainerCoords();
        const initialThumbBcr = (_a = audioMessageContainer.querySelector('.audio-thumb')) === null || _a === void 0 ? void 0 : _a.getBoundingClientRect();
        const initialThumbLeft = coords.x(initialThumbBcr.left + initialThumbBcr.width / 2);
        const initialThumbTop = coords.y(initialThumbBcr.top + initialThumbBcr.height / 2);
        const initialThumbSize = initialThumbBcr.width;
        const contentStyle = window.getComputedStyle(content);
        const initialRadiuses = [
            contentStyle.borderStartStartRadius,
            contentStyle.borderStartEndRadius,
            contentStyle.borderEndEndRadius,
            contentStyle.borderEndStartRadius
        ];
        drawCurrentFrame();
        animatedCanvas.style.left = initialThumbLeft + 'px';
        animatedCanvas.style.top = initialThumbTop + 'px';
        animatedCanvas.style.width = initialThumbSize + 'px';
        animatedCanvas.style.height = initialThumbSize + 'px';
        animatedCanvas.style.borderRadius = '50%';
        getBubblesContainer().append(animatedCanvas);
        transcribe.style.removeProperty('display');
        const initialHeight = content.clientHeight;
        const initialWidth = content.clientWidth;
        content.style.height = initialHeight + 'px';
        content.style.width = initialWidth + 'px';
        content.style.overflow = 'hidden';
        content.style.setProperty('background', contentStyle.background, 'important');
        audioMessageContainer.style.width = audioMessageContainer.clientWidth + 'px';
        audioMessageContainer.style.height = audioMessageContainer.clientHeight + 'px';
        mediaContainer.style.opacity = '0';
        mediaContainer.style.position = 'absolute';
        mediaContainer.style.display = 'block';
        bubbleVideoClassNames.forEach((cls) => bubble.classList.add(cls));
        bubbleAudioClassNames.forEach((cls) => bubble.classList.remove(cls));
        selectorsToHideWhenCollapsed.forEach((selector) => {
            const elementToHide = bubble.querySelector(selector);
            elementToHide === null || elementToHide === void 0 ? void 0 : elementToHide.style.removeProperty('display');
        });
        await doubleRaf();
        if(!isAlive() || !animatedCanvas) {
            animatedCanvas?.remove();
            animatedCanvas = undefined;
            return;
        }
        const targetHeight = mediaContainer.clientHeight;
        const targetWidth = mediaContainer.clientWidth;
        const animCoords = insideBubbleContainerCoords();
        const contentBcr = content.getBoundingClientRect();
        const isOutBubble = bubble.classList.contains('is-out');
        const finalContentLeft = isOutBubble ? contentBcr.right - targetWidth : contentBcr.left;
        const targetLeft = animCoords.x(finalContentLeft + targetWidth / 2);
        const targetTop = animCoords.y(contentBcr.top + targetHeight / 2);
        const targetSize = targetWidth;
        const initialRadiusNums = initialRadiuses.map((r) => parseInt(r));
        animateValue(0, 1, ANIMATION_TIME, (progress) => {
            if(!isAlive() || !animatedCanvas) {
                return;
            }
            animatedCanvas.style.left = lerp(initialThumbLeft, targetLeft, progress) + 'px';
            animatedCanvas.style.top = lerp(initialThumbTop, targetTop, progress) + 'px';
            animatedCanvas.style.width = lerp(initialThumbSize, targetSize, progress) + 'px';
            animatedCanvas.style.height = lerp(initialThumbSize, targetSize, progress) + 'px';
            content.style.height = lerp(initialHeight, targetHeight, progress) + 'px';
            content.style.width = lerp(initialWidth, targetWidth, progress) + 'px';
            const tr = initialRadiusNums
                .map((r) => lerp(r, targetSize, progress * Math.sqrt(progress)) + 'px')
                .join(' ');
            content.style.setProperty('border-radius', tr);
            audioMessageContainer.style.opacity = lerp(0.5, 0, Math.min(1, progress * 2)) + '';
            drawCurrentFrame();
        }, {
            easing: simpleEasing,
            onEnd: () => {
                animatedCanvas?.remove();
                animatedCanvas = undefined;
                if(!isAlive()) {
                    return;
                }
                audioMessageContainer.style.display = 'none';
                mediaContainer.style.removeProperty('opacity');
                mediaContainer.style.removeProperty('position');
                mediaContainer.style.display = 'block';
                content.style.removeProperty('overflow');
                content.style.removeProperty('background');
                content.style.removeProperty('width');
                content.style.removeProperty('height');
                content.style.removeProperty('max-width');
                content.style.removeProperty('border-radius');
                audioMessageContainer.style.removeProperty('width');
                audioMessageContainer.style.removeProperty('height');
                audioMessageContainer.style.removeProperty('opacity');
                videoSentTime.style.removeProperty('display');
            }
        });
    }
    async function showAudio() {
        if (!rootScope.getPremium()) {
            toastNew({
                langPackKey: 'AudioAndVideoTranscription.PremiumAlert',
                langPackArguments: [anchorCallback(() => {
                        hideToast();
                        PopupPremium.show({ feature: 'voice_to_text' });
                    })]
            });
            return;
        }
        if (isTranscribeDisabled)
            return;
        isTranscribeDisabled = true;
        if (!hasAddedTranscription) {
            hasAddedTranscription = true;
            const spinner = new SpinnerElement();
            transcribe.append(spinner);
            const transcribedText = document.createElement('div');
            transcribedText.classList.add('video-transcribed-text');
            try {
                const transcribeResult = await backend.messages.transcribeAudio(message, true);
                if(!isAlive()) {
                    spinner.remove();
                    return;
                }
                if(!transcribeResult.text)
                    throw '';
                transcribedText.innerText = transcribeResult.text;
            }
            catch(err) {
                if(!isAlive()) {
                    spinner.remove();
                    return;
                }
                transcribedText.append(i18n('Chat.Voice.Transribe.Error'));
            }
            audioMessageContainer.append(transcribedText);
            transcribedText.append(audioSentTime);
            transcribedText.append(createElementFromMarkup(`<span class="clearfix"></span>`));
            spinner.remove();
        }
        if(!isAlive()) {
            return;
        }
        const bcr = content.getBoundingClientRect();
        const initialSize = bcr.width;
        const coords = insideBubbleContainerCoords();
        animatedCanvas = document.createElement('canvas');
        animatedCanvas.width = initialSize;
        animatedCanvas.height = initialSize;
        drawCurrentFrame();
        animatedCanvas.style.position = 'absolute';
        animatedCanvas.style.zIndex = '1000';
        animatedCanvas.style.transform = 'translate(-50%, -50%)';
        const initialLeft = coords.x(bcr.left + bcr.width / 2);
        const initialTop = coords.y(bcr.top + bcr.height / 2);
        animatedCanvas.style.left = initialLeft + 'px';
        animatedCanvas.style.top = initialTop + 'px';
        animatedCanvas.style.width = initialSize + 'px';
        animatedCanvas.style.height = initialSize + 'px';
        animatedCanvas.style.borderRadius = '50%';
        getBubblesContainer().append(animatedCanvas);
        const initialHeight = content.clientHeight;
        const initialWidth = content.clientWidth;
        const initialRadius = Math.max(initialHeight, content.clientWidth);
        bubbleVideoClassNames.forEach((cls) => bubble.classList.remove(cls));
        bubbleAudioClassNames.forEach((cls) => bubble.classList.add(cls));
        const computedStyle = window.getComputedStyle(content);
        const targetRadiuses = [
            computedStyle.borderStartStartRadius,
            computedStyle.borderStartEndRadius,
            computedStyle.borderEndEndRadius,
            computedStyle.borderEndStartRadius
        ];
        // console.log('[video-trans] targetRadius', targetRadius)
        content.style.height = initialHeight + 'px';
        content.style.width = initialWidth + 'px';
        content.style.setProperty('border-radius', initialRadius + 'px');
        // content.style.borderRadius = 280 + 'px !important';
        mediaContainer.style.display = 'none';
        transcribe.style.display = 'none';
        videoSentTime.style.display = 'none';
        content.style.overflow = 'hidden';
        const contentWrapper = bubble.querySelector('.bubble-content-wrapper');
        contentWrapper.style.position = 'relative';
        audioMessageContainer.style.display = 'block';
        const measure = createElementFromMarkup(`
  <div style="position: absolute;width:min-content;opacity:0;"></div>
`);
        measure.append(audioMessageContainer);
        contentWrapper.append(measure);
        await doubleRaf();
        if(!isAlive()) {
            measure.remove();
            animatedCanvas?.remove();
            animatedCanvas = undefined;
            return;
        }
        const targetWidth = measure.clientWidth;
        const targetHeight = measure.clientHeight;
        const audioStyle = window.getComputedStyle(audioMessageContainer);
        audioMessageContainer.style.width =
            targetWidth - (+parseFloat(audioStyle.marginLeft) + parseFloat(audioStyle.marginRight)) + 'px';
        const bubbleTail = bubble.querySelector('.bubble-tail');
        selectorsToHideWhenCollapsed.forEach((selector) => {
            const elementToHide = bubble.querySelector(selector);
            if(elementToHide)
                elementToHide.style.setProperty('display', 'none', 'important');
        });
        measure.remove();
        content.append(audioMessageContainer);
        await doubleRaf();
        if(!isAlive()) {
            animatedCanvas?.remove();
            animatedCanvas = undefined;
            return;
        }
        contentWrapper.style.removeProperty('position');
        await doubleRaf();
        if(!isAlive() || !animatedCanvas) {
            animatedCanvas?.remove();
            animatedCanvas = undefined;
            return;
        }
        const bubbleStyle = bubbleTail ? window.getComputedStyle(bubbleTail) : undefined;
        const initialTailTransform = bubbleStyle?.transform;
        if(bubbleTail) {
            bubbleTail.style.transform = `${initialTailTransform !== 'none' ? initialTailTransform : ''} translateX(calc(100% * var(--reflect)))`;
            bubbleTail.style.transition = '.2s';
        }
        const animCoords = insideBubbleContainerCoords();
        const contentBcr = content.getBoundingClientRect();
        const thumbBcr = audioMessageContainer.querySelector('.audio-thumb')?.getBoundingClientRect();
        const isOutBubble = bubble.classList.contains('is-out');
        const finalContentLeft = isOutBubble ? contentBcr.right - targetWidth : contentBcr.left;
        const thumbOffsetX = thumbBcr ? (thumbBcr.left + thumbBcr.width / 2) - contentBcr.left : targetWidth / 2;
        const thumbOffsetY = thumbBcr ? (thumbBcr.top + thumbBcr.height / 2) - contentBcr.top : targetHeight / 2;
        const targetLeft = animCoords.x(finalContentLeft + thumbOffsetX);
        const targetTop = animCoords.y(contentBcr.top + thumbOffsetY);
        const targetSize = thumbBcr ? thumbBcr.width : initialSize;
        const targetRadiusNums = targetRadiuses.map((r) => parseInt(r));
        if(true)
            animateValue(0, 1, ANIMATION_TIME, (progress) => {
                if(!isAlive() || !animatedCanvas) {
                    return;
                }
                animatedCanvas.style.left = lerp(initialLeft, targetLeft, progress) + 'px';
                animatedCanvas.style.top = lerp(initialTop, targetTop, progress) + 'px';
                animatedCanvas.style.width = lerp(initialSize, targetSize, progress) + 'px';
                animatedCanvas.style.height = lerp(initialSize, targetSize, progress) + 'px';
                content.style.height = lerp(initialHeight, targetHeight, progress) + 'px';
                content.style.width = lerp(initialWidth, targetWidth, progress) + 'px';
                const tr = targetRadiusNums
                    .map((r) => lerp(initialRadius, r, Math.min(1, progress * 1)) + 'px')
                    .join(' ');
                content.style.setProperty('border-radius', tr);
                drawCurrentFrame();
            }, {
                easing: simpleEasing,
                onEnd: async() => {
                    isTranscribeDisabled = false;
                    if(!isAlive()) {
                        animatedCanvas?.remove();
                        animatedCanvas = undefined;
                        return;
                    }
                    if(animatedCanvas) {
                        animatedCanvas.style.opacity = '1';
                        animatedCanvas.style.transition = '.2s';
                    }
                    content.style.removeProperty('overflow');
                    bubbleTail?.style.removeProperty('transform');
                    await doubleRaf();
                    if(!isAlive()) {
                        animatedCanvas?.remove();
                        animatedCanvas = undefined;
                        return;
                    }
                    if(animatedCanvas) {
                        animatedCanvas.style.opacity = '0';
                    }
                    await pause(200);
                    animatedCanvas?.remove();
                    animatedCanvas = undefined;
                    if(!isAlive()) {
                        return;
                    }
                    content.style.removeProperty('width');
                    content.style.removeProperty('height');
                    content.style.removeProperty('border-radius');
                    audioMessageContainer.style.removeProperty('width');
                    audioMessageContainer.style.removeProperty('height');
                    bubbleTail?.style.removeProperty('transition');
                }
            });
    }
    transcribe.addEventListener('click', () => {
        showAudio();
    });
    (async () => {
        const closeButton = document.createElement('div');
        closeButton.classList.add('audio-to-text-button');
        closeButton.append(Icon('up'));
        closeButton.addEventListener('click', () => {
            hideAudio();
        });
        const globalMedia = await globalMediaDeferred;
        if(!isAlive()) {
            return;
        }
        const audioElement = await wrapDocument({
            message: message,
            middleware: activeMiddleware,
            customAudioToTextButton: closeButton,
            shouldWrapAsVoice: true,
            globalMedia,
            searchContext
        });
        if(!isAlive()) {
            return;
        }
        audioMessageContainer.append(audioElement);
        // audioContainer.append(transcribedText);
    })();
}
