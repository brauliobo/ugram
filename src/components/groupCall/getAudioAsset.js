import AudioAssetPlayer from '@helpers/audioAssetPlayer';
let audioAsset;
export default function getGroupCallAudioAsset() {
    return audioAsset !== null && audioAsset !== void 0 ? audioAsset : (audioAsset = new AudioAssetPlayer({
        connect: 'group_call_connect.mp3',
        end: 'group_call_end.mp3',
        start: 'group_call_start.mp3',
        allowtalk: 'voip_onallowtalk.mp3'
    }));
}
