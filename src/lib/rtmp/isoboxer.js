/* based on codem-isoboxer v0.3.8 https://github.com/madebyhiro/codem-isoboxer/blob/master/LICENSE.txt */

import {Cursor, ISOBoxerUtils} from '@lib/rtmp/isoboxer/utils';
import ISOBox from '@lib/rtmp/isoboxer/isoBox';
import registerBoxProcessors from '@lib/rtmp/isoboxer/boxProcessors';

registerBoxProcessors(ISOBox);

const ISOBoxer = {};

ISOBoxer.parseBuffer = function(arrayBuffer) {
  return new ISOFile(arrayBuffer).parse();
};

ISOBoxer.addBoxProcessor = function(type, parser) {
  if(typeof type !== 'string' || typeof parser !== 'function') {
    return;
  }
  ISOBox.prototype._boxProcessors[type] = parser;
};

ISOBoxer.createFile = function() {
  return new ISOFile();
};

// See ISOBoxer.append() for 'pos' parameter syntax
ISOBoxer.createBox = function(type, parent, pos) {
  const newBox = ISOBox.create(type);
  if(parent) {
    parent.append(newBox, pos);
  }
  return newBox;
};

// See ISOBoxer.append() for 'pos' parameter syntax
ISOBoxer.createFullBox = function(type, parent, pos) {
  const newBox = ISOBoxer.createBox(type, parent, pos);
  newBox.version = 0;
  newBox.flags = 0;
  return newBox;
};

ISOBoxer.Utils = ISOBoxerUtils;
ISOBoxer.Cursor = Cursor;

function ISOFile(arrayBuffer) {
  this._cursor = new ISOBoxer.Cursor();
  this.boxes = [];
  if(arrayBuffer) {
    this._raw = new DataView(arrayBuffer);
  }
}

ISOFile.prototype.fetch = function(type) {
  const result = this.fetchAll(type, true);
  return (result.length ? result[0] : null);
};

ISOFile.prototype.fetchAll = function(type, returnEarly) {
  const result = [];
  ISOFile._sweep.call(this, type, result, returnEarly);
  return result;
};

ISOFile.prototype.parse = function() {
  this._cursor.offset = 0;
  this.boxes = [];
  while(this._cursor.offset < this._raw.byteLength) {
    const box = ISOBox.parse(this);

    // Box could not be parsed
    if(typeof box.type === 'undefined') break;

    this.boxes.push(box);
  }
  return this;
};

ISOFile._sweep = function(type, result, returnEarly) {
  if(this.type && this.type == type) result.push(this);
  for(const box in this.boxes) {
    if(result.length && returnEarly) return;
    ISOFile._sweep.call(this.boxes[box], type, result, returnEarly);
  }
};

ISOFile.prototype.write = function() {
  let length = 0;

  for(let i = 0; i < this.boxes.length; i++) {
    length += this.boxes[i].getLength(false);
  }

  const bytes = new Uint8Array(length);
  this._rawo = new DataView(bytes.buffer);
  this.bytes = bytes;
  this._cursor.offset = 0;

  for(let i = 0; i < this.boxes.length; i++) {
    this.boxes[i].write();
  }

  return bytes.buffer;
};

ISOFile.prototype.append = function(box, pos) {
  ISOBoxer.Utils.appendBox(this, box, pos);
};

export default ISOBoxer;
