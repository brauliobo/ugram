import {describe, expect, it} from 'vitest';
import reconcileValue, {assignObject, cloneValue, reconcileValueWithStatus} from './reconcileValue';

describe('reconcileValue (single-pass)', () => {
  it('returns changed: false and preserves references for equal nested objects, arrays, Dates, and Uint8Arrays', () => {
    const thumb = new Uint8Array([1, 2, 3, 4]);
    const buf = new Uint8Array([9, 8]).buffer;
    const date = new Date(1700000000000);
    const current = {
      a: 1,
      b: {c: 'hello', d: [1, {x: true}], thumb, buf, date}
    };
    const next = {
      a: 1,
      b: {
        c: 'hello',
        d: [1, {x: true}],
        thumb: new Uint8Array([1, 2, 3, 4]),
        buf: new Uint8Array([9, 8]).buffer,
        date: new Date(1700000000000),
        ignored: undefined
      }
    };

    const result = reconcileValueWithStatus(current, next);
    expect(result.changed).toBe(false);
    expect(result.value).toBe(current);
    expect(current.b.thumb).toBe(thumb);
    expect(current.b.buf).toBe(buf);
    expect(current.b.date).toBe(date);
    expect('ignored' in current.b).toBe(false);
  });

  it('mutates in place and preserves untouched sibling references on partial nested updates', () => {
    const untouched = {nested: [1, 2, 3]};
    const current = {
      id: 1,
      untouched,
      meta: {count: 1, flags: {muted: false}},
      items: [{id: 1, title: 'A'}, {id: 2, title: 'B'}]
    };
    const metaRef = current.meta;
    const itemsRef = current.items;
    const firstItemRef = current.items[0];
    const secondItemRef = current.items[1];

    const result = reconcileValueWithStatus(current, {
      id: 1,
      untouched: {nested: [1, 2, 3]},
      meta: {count: 2, flags: {muted: false}},
      items: [{id: 1, title: 'A'}, {id: 2, title: 'B2'}]
    });

    expect(result.changed).toBe(true);
    expect(result.value).toBe(current);
    expect(current.untouched).toBe(untouched);
    expect(current.meta).toBe(metaRef);
    expect(current.meta.count).toBe(2);
    expect(current.items).toBe(itemsRef);
    expect(current.items[0]).toBe(firstItemRef);
    expect(current.items[1]).not.toBe(secondItemRef);
    expect(current.items[1].title).toBe('B2');
  });

  it('detects Uint8Array byte differences and clones the replacement', () => {
    const current = {bytes: new Uint8Array([1, 2, 3])};
    const incoming = new Uint8Array([1, 2, 4]);
    const result = reconcileValueWithStatus(current, {bytes: incoming});
    expect(result.changed).toBe(true);
    expect(Array.from(current.bytes)).toEqual([1, 2, 4]);
    expect(current.bytes).not.toBe(incoming);
  });

  it('handles key deletion, array shrinking, and type switches', () => {
    const current = {keep: 1, drop: 2, arr: [1, 2, 3]};
    const res = reconcileValueWithStatus(current, {keep: 1, arr: [1]});
    expect(res.changed).toBe(true);
    expect('drop' in current).toBe(false);
    expect(current.arr).toEqual([1]);

    const replaced = reconcileValue(current, [1, 2]);
    expect(replaced).toEqual([1, 2]);
  });

  it('cloneValue and assignObject handle plain objects and typed arrays', () => {
    const cloned = cloneValue({a: [1, new Uint8Array([5, 6])], d: new Date(100)});
    expect(cloned.a[1]).toBeInstanceOf(Uint8Array);
    expect(Array.from(cloned.a[1])).toEqual([5, 6]);
    expect(cloned.d.getTime()).toBe(100);

    const target = {a: 1, b: 2};
    expect(assignObject(target, {a: 3})).toBe(target);
    expect(target).toEqual({a: 3});
  });
});
