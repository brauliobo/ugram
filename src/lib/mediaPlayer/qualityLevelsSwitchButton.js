import {mountVue} from '@/vue';
import {hlsInstancesByVideo} from '@lib/hls/hlsInstancesByVideo';
import {snapQualityHeight} from '@lib/hls/snapQualityHeight';
import QualityLevelsSwitchButton from '@/vue/media/QualityLevelsSwitchButton.vue';

export function createQualityLevelsModel(video) {
  let state = {options: [], selectedHeight: undefined, loading: false};
  let disposed = false;
  let detachManifest;
  const listeners = new Set();
  const update = (patch) => {
    if(disposed) return;
    state = {...state, ...patch};
    listeners.forEach((listener) => listener(state));
  };
  const select = (option) => {
    if(disposed) return;
    const hls = hlsInstancesByVideo.get(video);
    if(!hls) return;
    if(option.id === 'auto') {
      hls.currentLevel = -1;
      update({selectedHeight: undefined});
      return;
    }
    let optimal = option.levels[0];
    option.levels.forEach((level) => {
      if(level.bitrate < hls.bandwidthEstimate) optimal = level;
    });
    hls.currentLevel = hls.levels.indexOf(optimal);
    update({selectedHeight: option.id});
  };
  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    async load() {
      const hls = hlsInstancesByVideo.get(video);
      if(!hls || state.loading || state.options.length) return;
      update({loading: true});
      const {default: Hls} = await import('hls.js');
      const levels = hls.levels?.length ? hls.levels : await new Promise((resolve) => {
        let settled = false;
        const finish = (levels) => {
          if(settled) return;
          settled = true;
          hls.off?.(Hls.Events.MANIFEST_PARSED, onManifest);
          detachManifest = undefined;
          resolve(levels);
        };
        const onManifest = (_, data) => {
          finish(data.levels);
        };
        hls.on(Hls.Events.MANIFEST_PARSED, onManifest);
        detachManifest = () => finish([]);
      });
      if(disposed) return;
      const heights = [...new Set(levels.map((level) => snapQualityHeight(level.height)))].sort((a, b) => b - a);
      update({
        loading: false,
        options: [
          {id: 'auto'},
          ...heights.map((height) => ({
            id: height,
            levels: levels.filter((level) => snapQualityHeight(level.height) === height).sort((a, b) => a.bitrate - b.bitrate)
          }))
        ]
      });
    },
    select,
    dispose() {
      disposed = true;
      detachManifest?.();
      listeners.clear();
    }
  };
}

export function createQualityLevelsSwitchButton(props) {
  const element = document.createElement('div');
  const model = createQualityLevelsModel(props.video);
  let controls;
  const mount = mountVue({
    component: QualityLevelsSwitchButton,
    target: element,
    props: {
      model,
      skin: props.skin,
      onMenuToggle: props.onMenuToggle,
      controlsRef: (value) => controls = value
    }
  });
  return {
    element,
    get controls() {
      return controls;
    },
    dispose() {
      mount.unmount();
      model.dispose();
      element.remove();
    }
  };
}
