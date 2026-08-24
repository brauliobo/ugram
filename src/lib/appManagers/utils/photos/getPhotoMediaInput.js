import getPhotoInput from '@appManagers/utils/photos/getPhotoInput';
export default function getPhotoMediaInput(photo) {
    return {
        _: 'inputMediaPhoto',
        id: getPhotoInput(photo),
        ttl_seconds: 0,
        pFlags: {}
    };
}
