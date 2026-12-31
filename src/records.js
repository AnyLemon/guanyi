/* 观易 · 卦记只保留保存时间和六个爻值，兼容原有本机数据。 */
(function (root) {
  'use strict';
  const key = 'guanyi.records.v1';
  const maxRows = 20000;
  const maxBytes = 2 * 1024 * 1024;
  const unavailable = '无法读取本机卦记，请检查浏览器的存储权限。';
  const damaged = '本机卦记格式异常。为保留原始数据，未写入任何改动。';
  const validCode = code => typeof code === 'string' && /^[6-9]{6}$/.test(code);
  const validDate = date => Number.isSafeInteger(date) && date > 0 && date < 8640000000000000;
  const idOf = row => row.date + '-' + row.code;
  const withId = row => ({ date: row.date, code: row.code, id: idOf(row) });
  const byDate = (a, b) => b.date - a.date;
  const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[\s,、]/g, '');

  function parse(text, importing) {
    const invalid = '备份格式不正确，请选择从“我的卦记”导出的 JSON 文件。';
    if (typeof text !== 'string') throw new Error(importing ? invalid : damaged);
    if (importing && (text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes)) {
      throw new Error('备份文件过大，请使用不超过 2 MB 的文件。');
    }
    let rows;
    try {
      rows = JSON.parse(text.replace(/^\uFEFF/, ''));
    } catch {
      throw new Error(importing ? invalid : damaged);
    }
    if (!Array.isArray(rows)) throw new Error(importing ? invalid : damaged);
    if (importing && rows.length > maxRows) throw new Error('每次最多可导入 20000 条卦记。');
    return rows.map((row, index) => {
      if (!row || !validCode(row.code) || !validDate(row.date)) {
        if (!importing) throw new Error(damaged);
        throw new Error('备份中第 ' + (index + 1) + ' 条的时间或爻值无效，本次未导入。');
      }
      // 不把外部文件的批注、问题文字、行号等其他字段带入本机。
      return { date: row.date, code: row.code };
    });
  }

  function create(storage, namesForCode = () => []) {
    let snapshot;
    // 同一组爻值的卦名始终相同。最多有 4⁶ 组，不缓存查询历史。
    const names = new Map();

    function currentText() {
      try {
        return storage.getItem(key);
      } catch {
        throw new Error(unavailable);
      }
    }

    function read() {
      // 每次都核对实际存储内容，即使没有收到另一标签页的 storage 事件。
      const text = currentText();
      if (snapshot && snapshot.text === text) return snapshot;
      const rows = text === null ? [] : parse(text, false);
      const ids = new Set();
      const codes = new Set();
      const unique = [];
      for (const row of rows) {
        const id = idOf(row);
        if (ids.has(id)) continue;
        ids.add(id);
        codes.add(row.code);
        unique.push(row);
      }
      snapshot = { text, ids, codes, rows: unique.sort(byDate) };
      return snapshot;
    }

    function write(rows, original) {
      const text = JSON.stringify(rows);
      // 大批量合并期间，若已发现另一页面改动卦记，避免覆盖它。
      if (currentText() !== original.text) throw new Error('卦记已在其他页面更新，请重新尝试。');
      // 每次只写入一次完整数据，导入失败时不清空旧键。
      try {
        storage.setItem(key, text);
      } catch (err) {
        if (err && err.name === 'QuotaExceededError') {
          throw new Error('本机存储空间不足。请先导出卦记备份，再清理空间。');
        }
        throw new Error('无法写入卦记，请检查浏览器的存储权限。');
      }
      snapshot = undefined;
    }

    function page(query = '', limit = maxRows, filter, matchNote, compare) {
      const data = read();
      const raw = normalize(query);
      const needle = raw.length > 1 && raw.endsWith('卦') ? raw.slice(0, -1) : raw;
      if (data.needle !== needle) {
        const hits = new Set();
        if (needle) {
          const numeric = /^\d+$/.test(needle);
          for (const code of data.codes) {
            if (numeric) {
              if (code.includes(needle)) hits.add(code);
              continue;
            }
            if (!names.has(code)) names.set(code, namesForCode(code).map(normalize));
            if (names.get(code).some(word => word.includes(needle))) hits.add(code);
          }
        }
        data.hits=hits;
        data.matches = needle ? data.rows.filter(row => hits.has(row.code)) : data.rows;
        data.needle = needle;
      }
      let matches=data.matches;
      if (matchNote && raw) {
        matches=data.rows.filter(row=>data.hits.has(row.code) || matchNote(idOf(row),raw));
      }
      if (filter) matches=matches.filter(row=>filter(idOf(row)));
      if (compare) matches=matches.slice().sort((a,b)=>compare(idOf(a),idOf(b)));
      const rows = matches.slice(0, Math.max(0, limit)).map(withId);
      return {rows,total:data.rows.length,matched:matches.length};
    }

    function save(code) {
      if (!validCode(code)) throw new Error('卦记需要六位爻值，每位只能是 6、7、8 或 9。');
      const data = read();
      const {rows, ids} = data;
      if (rows.length >= maxRows) throw new Error('本机已存满 20000 条，请先导出备份并清理卦记。');
      const row = { date: Date.now(), code };
      while (ids.has(idOf(row))) row.date++;
      if (!validDate(row.date)) throw new Error('无法保存卦记，请检查设备的日期与时间。');
      write([...rows, row].sort(byDate), data);
      return withId(row);
    }

    function remove(id) {
      const data = read();
      if (!data.ids.has(id)) return false;
      write(data.rows.filter(row => idOf(row) !== id), data);
      return true;
    }

    function planImport(text) {
      const incoming = parse(text, true);
      const data = read();
      const rows = data.rows.slice();
      const seen = new Set(data.ids);
      const originalSize = rows.length;
      for (const row of incoming) {
        const id = idOf(row);
        if (seen.has(id)) continue;
        seen.add(id);
        rows.push(row);
      }
      const added = rows.length - originalSize;
      if (added && rows.length > maxRows) {
        throw new Error('合并后超过 20000 条卦记，本次未导入。请先备份并清理卦记。');
      }
      const sorted=incoming.sort(byDate);
      const skipped=incoming.length-added;
      return {
        total:incoming.length, added, skipped, newest:sorted[0]?.date, oldest:sorted.at(-1)?.date,
        commit(){
          if (added) write(rows.sort(byDate),data);
          return {added,skipped};
        }
      };
    }

    return {
      list: () => read().rows.map(withId),
      page,
      has: code => read().codes.has(code),
      hasId: id => read().ids.has(id),
      save,
      remove,
      exportText: () => JSON.stringify(read().rows, null, 2),
      planImport,
      importText:text=>planImport(text).commit()
    };
  }

  root.YiRecords = { create, key, normalize };
  if (typeof module === 'object' && module.exports) module.exports = root.YiRecords;
})(globalThis);
