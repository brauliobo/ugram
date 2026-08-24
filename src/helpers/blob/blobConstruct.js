/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import toArray from '@helpers/array/toArray';
import blobSafeMimeType from '@helpers/blob/blobSafeMimeType';
export default function blobConstruct(blobParts, mimeType = '') {
    blobParts = toArray(blobParts);
    const safeMimeType = blobSafeMimeType(mimeType);
    const blob = new Blob(blobParts, { type: safeMimeType });
    return blob;
}
