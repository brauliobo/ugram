import wrapPhoto from '@components/wrappers/photo';
import { MediaTsx } from '@components/wrappers/mediaTsx';
export default function PhotoTsx(props) {
    return (<MediaTsx {...props} itemKey="photo" loader={wrapPhoto}/>);
}
