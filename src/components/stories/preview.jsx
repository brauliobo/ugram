var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {createEffect, createSignal, on, onCleanup} from 'solid-js';
import {unwrap} from 'solid-js/store';
import rootScope from '@lib/rootScope';
import deferredPromise from '@helpers/cancellablePromise';
import {createStoryMediaController} from '@components/stories/storyMediaController';

export const wrapStoryMedia = props => {
    const controller = createStoryMediaController(Object.assign(Object.assign({}, props), {storyItem: unwrap(props.storyItem)}));
    const [thumb, setThumb] = createSignal(controller.thumb());
    const [media, setMedia] = createSignal(controller.media());
    const [ready, setReady] = createSignal(controller.ready());
    const unsubscribers = [
        controller.thumb.subscribe(setThumb),
        controller.media.subscribe(setMedia),
        controller.ready.subscribe(setReady)
    ];
    onCleanup(() => {
        unsubscribers.forEach(unsubscribe => unsubscribe());
        controller.dispose();
    });
    return {
        container: controller.container,
        div: controller.div,
        media,
        mediaResult: controller.mediaResult,
        ready,
        thumb
    };
};

export const StoryPreview = props => {
    let {loadPromises} = props;
    if(loadPromises) delete props.loadPromises;
    const loadPromise = loadPromises && deferredPromise();
    loadPromises?.push(loadPromise);
    loadPromises = undefined;
    const [storyItem, setStoryItem] = createSignal(undefined, {equals: false});
    const [fragment, setFragment] = createSignal();
    rootScope.managers.acknowledged.appStoriesManager.getStoryById(props.peerId, props.storyId)
        .then(result => __awaiter(void 0, void 0, void 0, function* () {
        if(!result.cached) loadPromise?.resolve();
        setStoryItem(yield result.result);
    }));
    const onStoryItem = story => {
        if(!story) {
            props.onExpiredStory?.();
            loadPromise?.resolve();
            return;
        }
        onCleanup(() => loadPromise?.reject());
        const {container, ready} = wrapStoryMedia(Object.assign(Object.assign({}, props), {storyItem: story, forPreview: true}));
        createEffect(on(() => ready(), () => {
            loadPromise?.resolve();
            setFragment(container);
        }, {defer: true}));
    };
    createEffect(on(() => storyItem(), onStoryItem, {defer: true}));
    return <>{fragment}</>;
};
