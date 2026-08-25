import wrapDocument from '@components/wrappers/document';
import {MediaTsx} from '@components/wrappers/mediaTsx';

const loader = ({container, ...options}) => wrapDocument(options).then((element) => {
  container.append(element);
  return element;
});

export default function DocumentTsx(props) {
  return MediaTsx({...props, itemKey: 'message', loader});
}
