/* 观易 | 三钱法。所有数组一律按初爻至上爻存放。 */
(function (root) {
  'use strict';
  const names = ['老阴', '少阳', '少阴', '老阳'];
  const positions = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'];
  const trigrams = { '111':'乾', '110':'兑', '101':'离', '100':'震', '011':'巽', '010':'坎', '001':'艮', '000':'坤' };
  function lineName(bits, index) {
    const type = bits[index] === '1' ? '九' : '六';
    if (index === 0) return '初' + type;
    if (index === 5) return '上' + type;
    return type + '一二三四五'[index];
  }
  function toss() {
    const bytes = new Uint8Array(3);
    root.crypto.getRandomValues(bytes);
    return Array.from(bytes, byte => 2 + (byte % 2));
  }
  function total(coins) {
    if (!Array.isArray(coins) || coins.length !== 3 || Array.from(coins).some(v => v !== 2 && v !== 3)) {
      throw new Error('每次需要三枚铜钱，每枚计 2 或 3。');
    }
    return coins[0] + coins[1] + coins[2];
  }
  function parse(input) {
    const code = String(input).replace(/[６７８９]/g, v => String.fromCharCode(v.charCodeAt(0) - 65248))
      .replace(/[\s,，、]/g, '');
    if (!/^[6-9]{6}$/.test(code)) throw new Error('请按投掷顺序输入六个数字，每个数字只能是 6、7、8 或 9。');
    return [...code].map(Number);
  }
  function create(book) {
    const lookup = new Map(book.map(entry => [entry.bits, entry]));
    if (book.length !== 64 || lookup.size !== 64) throw new Error('请检查卦表是否完整。');
    function read(values) {
      if (!Array.isArray(values) || values.length !== 6 ||
          Array.from(values).some(v => ![6,7,8,9].includes(v))) throw new Error('爻值无效。');
      const moving = [], bits = [], changed = [];
      values.forEach((v, i) => {
        const flips = v === 6 || v === 9;
        if (flips) moving.push(i);
        bits.push(v % 2);
        changed.push(flips ? 1 - v % 2 : v % 2);
      });
      const base = lookup.get(bits.join(''));
      const next = moving.length ? lookup.get(changed.join('')) : null;
      if (!base || (moving.length && !next)) throw new Error('未找到对应卦象。');
      return {base, next, moving, special: moving.length === 6 ? base.special || null : null};
    }
    // Reverse the two diagrams without a random draw. Equal diagrams are static.
    const ids = new Map(book.map(g=>[g.id,g]));
    function fromPair(baseId,nextId) {
      if (!Number.isInteger(baseId) || !Number.isInteger(nextId) || !ids.has(baseId) || !ids.has(nextId))
        throw Error('请选好本卦和之卦。没有变化时，请选静卦。');
      const base=ids.get(baseId), next=ids.get(nextId);
      return [...base.bits].map((bit,i)=>bit===next.bits[i] ?
        (bit==='1'?7:8) : (bit==='1'?9:6));
    }
    return {read,fromPair};
  }
  const api = {names, positions, trigrams, lineName, toss, total, parse, create};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Yi = api;
})(globalThis);
