export default function setCurrentTime(media, currentTime) {
    if(media?._ugramTranscode) {
        media._ugramTranscode.seekTo(currentTime);
        return;
    }
    media.isSeeking = true;
    media.currentTime = currentTime;
}
