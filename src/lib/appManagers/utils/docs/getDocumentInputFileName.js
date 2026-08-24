import { getFileNameByLocation } from '@helpers/fileName';
import getDocumentInputFileLocation from '@appManagers/utils/docs/getDocumentInputFileLocation';
export default function getDocumentInputFileName(doc, thumbSize) {
    return getFileNameByLocation(getDocumentInputFileLocation(doc, thumbSize), { fileName: doc.file_name });
}
