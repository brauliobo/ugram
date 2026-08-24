import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
export function getCollectibleName(gift) {
    return `${gift.title} #${numberThousandSplitter(gift.num, ',')}`;
}
