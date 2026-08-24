import wrapVideo from '@components/wrappers/video';
import { MediaTsx } from '@components/wrappers/mediaTsx';
export default function VideoTsx(props) {
    return (<MediaTsx {...props} itemKey="doc" loader={wrapVideo}/>);
}
