import {existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileTemplate, parse} from '@vue/compiler-sfc';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

const read = (path) => readFileSync(resolve('src/components/vueTabs', path), 'utf8');

function compile(path) {
  const filename = resolve('src/components/vueTabs', path);
  const {descriptor} = parse(readFileSync(filename, 'utf8'), {filename});
  const result = compileTemplate({
    filename,
    id: path,
    preprocessLang: descriptor.template.lang,
    source: descriptor.template.content
  });
  expect(result.errors, path).toEqual([]);
}

describe('Speakers and Camera native Vue boundary', () => {
  it('renders the complete tab and picker in Vue/Pug without reverse-Solid bridges', () => {
    const sources = [
      read('SpeakersAndCameraTab.vue'),
      read('SpeakersCameraDevicePicker.vue')
    ].join('\n');

    expect(sources).toMatch(/<template lang="pug">/);
    expect(sources).toMatch(/MicrophoneLevelMeter/);
    expect(sources).not.toMatch(/solid-js|mountVue|showOutputDevicePopup|callDevicePicker|__awaiter|document\.createElement/);
    compile('SpeakersAndCameraTab.vue');
    compile('SpeakersCameraDevicePicker.vue');
  });

  it('keeps state and actions framework neutral and media capture behind acquireStream', () => {
    const sources = [
      read('speakersAndCameraController.js'),
      read('speakersAndCameraModel.js')
    ].join('\n');

    expect(sources).toMatch(/helpers\/acquireStream/);
    expect(sources).not.toMatch(/from ['"](?:vue|solid-js)|getUserMedia|invokeApi|__awaiter/);
  });

  it('removes the proven zero-consumer Solid owners', () => {
    expect(existsSync(resolve('src/components/sidebarLeft/tabs/speakersAndCamera.jsx'))).toBe(false);
    expect(existsSync(resolve('src/components/call/cameraSection.jsx'))).toBe(false);
    expect(existsSync(resolve('src/components/call/microphoneLevelMeter.jsx'))).toBe(false);

    const registry = readFileOrBundle('src/components/solidJsTabs/tabs.js');
    expect(registry).toMatch(/AppSpeakersAndCameraTab = scaffoldVueTab/);
    expect(registry).toMatch(/SpeakersAndCameraTab\.vue/);
  });
});
