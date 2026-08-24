export default function setCurrentTime(media, currentTime) {
    media.isSeeking = true;
    media.currentTime = currentTime;
}
