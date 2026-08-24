import simulateEvent from '@helpers/dom/dispatchEvent';
export default function stopTrack(track) {
    track.stop();
    simulateEvent(track, 'ended');
}
