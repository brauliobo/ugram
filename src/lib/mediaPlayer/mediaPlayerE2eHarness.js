import EventListenerBase from '@helpers/eventListenerBase';
import {hlsInstancesByVideo} from '@lib/hls/hlsInstancesByVideo';
import {createPlaybackRateButton} from './playbackRateButton';
import {createPreview} from './preview';
import {createQualityLevelsSwitchButton} from './qualityLevelsSwitchButton';
import {createSpeedDragHandler} from './speedDragHandler';

class PlaybackFixture extends EventListenerBase {
  constructor() {
    super();
    this.value = 1;
  }

  get playbackRate() {
    return this.value;
  }

  set playbackRate(value) {
    if(this.value === value) return;
    this.value = value;
    this.dispatchEvent('playbackParams');
  }
}

function createStoryboard() {
  const image = document.createElement('canvas');
  image.width = 320;
  image.height = 90;
  const context = image.getContext('2d');
  context.fillStyle = '#6c5ce7';
  context.fillRect(0, 0, 160, image.height);
  context.fillStyle = '#00b894';
  context.fillRect(160, 0, 160, image.height);
  return {
    image,
    frames: [
      {time: 10, left: 0, top: 0},
      {time: 20, left: 160, top: 0}
    ],
    frameWidth: 160,
    frameHeight: 90
  };
}

export async function mountMediaPlayerE2E() {
  const host = document.createElement('main');
  host.className = 'media-player-e2e-host';
  host.style.cssText = [
    'position:fixed',
    'inset:32px',
    'z-index:1000',
    'display:flex',
    'align-items:flex-end',
    'gap:16px',
    'padding:24px',
    'background:#202020'
  ].join(';');
  document.body.append(host);

  const controller = new PlaybackFixture();
  let generation = 0;
  let mounted;

  const disposeControls = () => {
    if(!mounted) return;
    mounted.rate.dispose();
    mounted.quality.dispose();
    mounted.speed.dispose();
    mounted.preview.dispose();
    hlsInstancesByVideo.delete(mounted.video);
    mounted.video.remove();
    mounted = undefined;
  };

  const mountControls = async() => {
    generation++;
    const video = document.createElement('video');
    video.dataset.testid = 'speed-drag-video';
    video.style.cssText = 'position:absolute;inset:0;width:640px;height:360px;z-index:0';
    Object.defineProperty(video, 'paused', {configurable: true, value: false});
    video.getBoundingClientRect = () => ({left: 32, top: 32, right: 672, bottom: 392, width: 640, height: 360});
    host.append(video);

    const levels = [
      {height: 1080, bitrate: 1200},
      {height: 1080, bitrate: 3200},
      {height: 720, bitrate: 700}
    ];
    const hls = {levels, bandwidthEstimate: 2400, currentLevel: -1};
    hlsInstancesByVideo.set(video, hls);

    const rate = createPlaybackRateButton({skin: 'ckin', controller});
    const quality = createQualityLevelsSwitchButton({skin: 'ckin', video});
    const speed = createSpeedDragHandler({video, controller, isMobile: false});
    const preview = createPreview({storyboard: createStoryboard()});
    for(const item of [rate, quality, speed, preview]) {
      item.element.style.cssText = 'position:relative;z-index:1';
    }
    host.append(rate.element, quality.element, speed.element, preview.element);
    preview.controls.setVisible(true);
    preview.controls.setTime(5);
    await Promise.resolve();
    await quality.controls.loadQualityLevels();
    mounted = {video, hls, rate, quality, speed, preview};
  };

  await mountControls();
  window.__mediaPlayerVaporE2E = {
    getState: () => ({
      generation,
      playbackRate: controller.playbackRate,
      qualityLevel: mounted?.hls.currentLevel,
      changingSpeed: mounted?.speed.controls.isChangingSpeed()
    }),
    setPreviewTime(time) {
      mounted?.preview.controls.setTime(time);
    },
    async cycle() {
      disposeControls();
      await mountControls();
    },
    destroy() {
      disposeControls();
      host.remove();
      delete window.__mediaPlayerVaporE2E;
    }
  };
}
