/* based on codem-isoboxer v0.3.8 https://github.com/madebyhiro/codem-isoboxer/blob/master/LICENSE.txt */

export const ISOBoxerUtils = {};

ISOBoxerUtils.dataViewToString = function(dataView, encoding) {
  const impliedEncoding = encoding || 'utf-8';
  if(typeof TextDecoder !== 'undefined') {
    return new TextDecoder(impliedEncoding).decode(dataView);
  }
  const a = [];
  let i = 0;

  if(impliedEncoding === 'utf-8') {
    /* The following algorithm is essentially a rewrite of the UTF8.decode at
    http://bannister.us/weblog/2007/simple-base64-encodedecode-javascript/
    */
    while(i < dataView.byteLength) {
      let c = dataView.getUint8(i++);
      if(c < 0x80) {
        // 1-byte character (7 bits)
      } else if(c < 0xe0) {
        // 2-byte character (11 bits)
        c = (c & 0x1f) << 6;
        c |= (dataView.getUint8(i++) & 0x3f);
      } else if(c < 0xf0) {
        // 3-byte character (16 bits)
        c = (c & 0xf) << 12;
        c |= (dataView.getUint8(i++) & 0x3f) << 6;
        c |= (dataView.getUint8(i++) & 0x3f);
      } else {
        // 4-byte character (21 bits)
        c = (c & 0x7) << 18;
        c |= (dataView.getUint8(i++) & 0x3f) << 12;
        c |= (dataView.getUint8(i++) & 0x3f) << 6;
        c |= (dataView.getUint8(i++) & 0x3f);
      }
      a.push(String.fromCharCode(c));
    }
  } else { // Just map byte-by-byte (probably wrong)
    while(i < dataView.byteLength) {
      a.push(String.fromCharCode(dataView.getUint8(i++)));
    }
  }
  return a.join('');
};

ISOBoxerUtils.utf8ToByteArray = function(string) {
  // Only UTF-8 encoding is supported by TextEncoder
  let u;
  if(typeof TextEncoder !== 'undefined') {
    u = new TextEncoder().encode(string);
  } else {
    u = [];
    for(let i = 0; i < string.length; ++i) {
      const c = string.charCodeAt(i);
      if(c < 0x80) {
        u.push(c);
      } else if(c < 0x800) {
        u.push(0xC0 | (c >> 6));
        u.push(0x80 | (63 & c));
      } else if(c < 0x10000) {
        u.push(0xE0 | (c >> 12));
        u.push(0x80 | (63 & (c >> 6)));
        u.push(0x80 | (63 & c));
      } else {
        u.push(0xF0 | (c >> 18));
        u.push(0x80 | (63 & (c >> 12)));
        u.push(0x80 | (63 & (c >> 6)));
        u.push(0x80 | (63 & c));
      }
    }
  }
  return u;
};

// Method to append a box in the list of child boxes
// The 'pos' parameter can be either:
//   - (number) a position index at which to insert the new box
//   - (string) the type of the box after which to insert the new box
//   - (object) the box after which to insert the new box
ISOBoxerUtils.appendBox = function(parent, box, pos) {
  box._offset = parent._cursor.offset;
  box._root = (parent._root ? parent._root : parent);
  box._raw = parent._raw;
  box._parent = parent;

  if(pos === -1) {
    // The new box is a sub-box of the parent but not added in boxes array,
    // for example when the new box is set as an entry (see dref and stsd for example)
    return;
  }

  if(pos === undefined || pos === null) {
    parent.boxes.push(box);
    return;
  }

  let index = -1;
  let type;

  if(typeof pos === 'number') {
    index = pos;
  } else {
    if(typeof pos === 'string') {
      type = pos;
    } else if(typeof pos === 'object' && pos.type) {
      type = pos.type;
    } else {
      parent.boxes.push(box);
      return;
    }

    for(let i = 0; i < parent.boxes.length; i++) {
      if(type === parent.boxes[i].type) {
        index = i + 1;
        break;
      }
    }
  }
  parent.boxes.splice(index, 0, box);
};

export function Cursor(initialOffset) {
  this.offset = (typeof initialOffset === 'undefined' ? 0 : initialOffset);
}
