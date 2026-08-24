export default function getStoryRepostInfo(story) {
    const fwdFrom = story.fwd_from;
    let mediaAreaChannelPost;
    if (!fwdFrom) {
        mediaAreaChannelPost = (story.media_areas || []).find((mediaArea) => mediaArea._ === 'mediaAreaChannelPost');
        if (!mediaAreaChannelPost) {
            return;
        }
    }
    return { fwdFrom, mediaAreaChannelPost };
}
