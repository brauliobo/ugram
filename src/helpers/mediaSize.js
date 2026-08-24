import calcImageInBox from '@helpers/calcImageInBox';
export class MediaSize {
    constructor(width = 0, height = width) {
        this.width = width;
        this.height = height;
    }
    aspect(boxSize, fitted) {
        return calcImageInBox(this.width, this.height, boxSize.width, boxSize.height, fitted);
    }
    aspectFitted(boxSize) {
        return this.aspect(boxSize, true);
    }
    aspectCovered(boxSize) {
        return this.aspect(boxSize, false);
    }
}
export function makeMediaSize(width, height) {
    return new MediaSize(width, height);
}
