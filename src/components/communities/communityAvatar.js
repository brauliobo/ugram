import {mountVueRegion, VueRegionMode} from '@/vue';
import CommunityAvatarSurface from '@components/vueTabs/CommunityAvatar.vue';
import CommunityAvatarEditorSurface from '@components/vueTabs/CommunityAvatarEditor.vue';
import {getMiddleware} from '@helpers/middleware';
import {i18n} from '@lib/langPack';
import {observeSolidCompatibility, registerSolidCompatibilityCleanup, unwrapSolidCompatibility} from '@lib/solidjs/compatibilityBoundary';

export function getCommunityAvatarStyle(size) {
  return {'--community-avatar-size': `${size}px`};
}

function cloneCommunityValue(value, seen = new Map()) {
  const unwrapped = unwrapSolidCompatibility(value);
  if(unwrapped !== value) return cloneCommunityValue(unwrapped, seen);
  if(value === null || typeof value !== 'object') return value;
  if(seen.has(value)) return seen.get(value);
  if(Array.isArray(value)) {
    const clone = [];
    seen.set(value, clone);
    value.forEach((item) => clone.push(cloneCommunityValue(item, seen)));
    return clone;
  }
  const clone = {};
  seen.set(value, clone);
  Object.keys(value).forEach((key) => {
    clone[key] = cloneCommunityValue(value[key], seen);
  });
  return clone;
}

export function getCloneableCommunityAvatarPeer(community, title) {
  if(!community) return;
  const peer = cloneCommunityValue(community);
  if(title !== undefined) peer.title = title;
  return peer;
}

function getMiddlewareProps(props, middlewareHelper) {
  return props.middleware || middlewareHelper.get();
}

export function mountCommunityAvatar(target, props = {}) {
  const middlewareHelper = props.middleware ? undefined : (props.middlewareHelper || getMiddleware());
  let mount;
  const handle = {
    element: undefined,
    update: undefined,
    dispose: undefined
  };
  const mountSurface = (nextProps) => {
    const community = getCloneableCommunityAvatarPeer(nextProps.community, nextProps.title);
    const title = nextProps.title ?? community?.title ?? '';
    mount = mountVueRegion({
      component: CommunityAvatarSurface,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        community,
        decorated: nextProps.decorated !== false,
        middleware: getMiddlewareProps(nextProps, middlewareHelper),
        peerId: nextProps.peerId,
        size: nextProps.size || 120,
        title
      },
      target
    });
    handle.element = target.firstElementChild;
    if(nextProps.class) handle.element?.classList.add(...String(nextProps.class).split(/\s+/).filter(Boolean));
  };
  mountSurface(props);
  let disposed = false;
  const middleware = props.middleware || middlewareHelper.get();
  handle.update = (nextProps = {}) => {
      if(disposed) return;
      mount.unmount();
      target.replaceChildren();
      mountSurface({...props, ...nextProps});
    };
  let observingInitialState = true;
  const observerDispose = observeSolidCompatibility(
    () => [props.community, props.peerId, props.title, props.size, props.decorated],
    () => {
      if(observingInitialState) return;
      handle.update();
    },
    middleware?.onClean
  );
  observingInitialState = false;
  handle.dispose = () => {
      if(disposed) return;
      disposed = true;
      observerDispose();
      mount.unmount();
      if(!props.middleware && !props.middlewareHelper) middlewareHelper.destroy();
    };
  registerSolidCompatibilityCleanup(handle.dispose);
  return handle;
}

export default function CommunityAvatar(props = {}) {
  const host = document.createElement('span');
  const mount = mountCommunityAvatar(host, props);
  const element = host.firstElementChild || host;
  element.dispose = () => mount.dispose();
  return element;
}

export function CommunityAvatarEditor(props = {}) {
  const host = document.createElement('span');
  const middlewareHelper = props.middleware ? undefined : (props.middlewareHelper || getMiddleware());
  const mount = mountVueRegion({
    component: CommunityAvatarEditorSurface,
    mode: VueRegionMode.PURE_VAPOR,
    props: {
      editor: props.avatarEdit || props.editor,
      hasPreview: !!props.hasPreview,
      middleware: getMiddlewareProps(props, middlewareHelper),
      peerId: props.peerId || props.community?.id?.toPeerId?.(true),
      size: props.size || 120,
      title: props.title || '',
      uploadLabel: props.uploadLabel || i18n('ChatAutomation.EditPhoto').textContent
    },
    target: host
  });
  const dispose = () => {
    mount.unmount();
    if(!props.middleware && !props.middlewareHelper) middlewareHelper.destroy();
  };
  const element = host.firstElementChild || host;
  element.dispose = dispose;
  return element;
}
