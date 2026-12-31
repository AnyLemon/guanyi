/* 观易 · 卦库查找。卦序采用通行本，拼音用于普通话导读。 */
(function (root) {
  'use strict';

  // 比、观、小畜按《重编国语辞典修订本》卦名义，解按《周易》注音 xiè。
  // https://dict.revised.moe.edu.tw/dictView.jsp?ID=321
  // https://dict.revised.moe.edu.tw/dictView.jsp?ID=4327
  // https://dict.revised.moe.edu.tw/dictView.jsp?ID=106936
  // https://www.hanyuguoxue.com/book/zhouyi/40
  const tones = [
    '', 'qián','kūn','zhūn','méng','xū','sòng','shī','bì',
    'xiǎo xù','lǚ','tài','pǐ','tóng rén','dà yǒu','qiān','yù',
    'suí','gǔ','lín','guàn','shì hé','bì','bō','fù',
    'wú wàng','dà xù','yí','dà guò','kǎn','lí','xián','héng',
    'dùn','dà zhuàng','jìn','míng yí','jiā rén','kuí','jiǎn','xiè',
    'sǔn','yì','guài','gòu','cuì','shēng','kùn','jǐng',
    'gé','dǐng','zhèn','gèn','jiàn','guī mèi','fēng','lǚ',
    'xùn','duì','huàn','jié','zhōng fú','xiǎo guò','jì jì','wèi jì'
  ];
  const pinyin = id => Number.isInteger(+id) && +id > 0 ? tones[+id] || '' : '';
  const symbols = {
    乾:'天', 兑:'泽', 离:'火', 震:'雷', 巽:'风', 坎:'水', 艮:'山', 坤:'地'
  };
  const sound = {
    天:'tiān', 泽:'zé', 火:'huǒ', 雷:'léi', 风:'fēng', 水:'shuǐ', 山:'shān', 地:'dì'
  };
  const {simple} = typeof module==='object' && module.exports ?
    require('./characters.js') : root.YiCharacters;
  const alternate = {
    3:['tún'], 8:['bǐ'], 9:['xiǎo chù','小蓄'], 12:['fǒu'], 20:['guān'],
    26:['dà chù','大蓄'], 29:['习坎','xí kǎn'], 40:['jiě']
  };
  const digits = '零一二三四五六七八九';
  function chinese(n) {
    if (n < 10) return digits[n];
    const tens = Math.floor(n / 10);
    return (tens === 1 ? '' : digits[tens]) + '十' + (n % 10 ? digits[n % 10] : '');
  }
  const numbers = new Map(tones.map((_, i) => [chinese(i), i]));
  function compact(s) {
    return simple(String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu, ''));
  }
  function plain(s) {
    return s.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('v','u');
  }
  const lineLabel = /^(初[六九]|[六九][二三四五]|上[六九]|用[六九])/;
  const position = /^第?([1-6一二三四五六初上])爻(?:辞)?$/;
  const positionIndex = {初:1, 一:1, 二:2, 三:3, 四:4, 五:5, 六:6, 上:6};
  // 「六二」指爻位，「第六二卦」和「六十二」仍为卦序。
  function ordinal(s) {
    if (s.length === 2 && lineLabel.test(s)) return null;
    const match = /^(?:第|卦序)?([0-9]+|[零〇一二三四五六七八九十两兩廿卅]+)卦?$/.exec(s);
    if (!match) return null;
    const n = match[1].replace(/^廿/,'二十').replace(/^卅/,'三十').replace(/[两兩]/g,'二');
    if (n.includes('十')) return numbers.get(n) ?? -1;
    return Number(n.replace(/[零〇一二三四五六七八九]/g, c => c === '〇' ? '0' : digits.indexOf(c)));
  }

  // 经文的数字索引保持兼容。传文用独立锚点，避免与卦辞、六爻及附辞混淆。
  function commentaries(g) {
    if (!g.tuan || !g.image) return [];
    return [
      {index:'tuan', label:'彖传', text:g.tuan},
      {index:'image', label:'大象', text:g.image},
      ...[...g.lines,...(g.special ? [g.special] : [])].map((l,i)=>({
        index:'xiang-'+i, label:'小象 · '+l.label, text:l.image
      }))
    ];
  }
  const commentaryLabel = /^(彖传?|彖曰|大象传?|小象传?|象传|象曰)/;
  function commentary(row, text) {
    const label = commentaryLabel.exec(text)?.[0];
    const phrase = label ? text.slice(label.length).replace(/^曰/,'') : text;
    if (!label && (phrase.length<2 || lineLabel.test(phrase) && phrase.length===2)) return;
    const fields = row.commentaries.filter(p => {
      if (!label) return true;
      if (label.startsWith('彖')) return p.index==='tuan';
      if (label.startsWith('大')) return p.index==='image';
      if (label.startsWith('小')) return p.index.startsWith('xiang-');
      return p.index!=='tuan';
    });
    return fields.find(p=>p.key===phrase) ||
      fields.find(p=>p.key.includes(phrase) || (label && p.index.startsWith('xiang-') &&
        (compact(p.label.slice(-2))+p.key).startsWith(phrase)));
  }
  function index(g) {
    const {id, name, fullName, upper, lower} = g;
    const top = symbols[upper], bottom = symbols[lower];
    const aliases = [name, fullName, top + bottom + name, String.fromCodePoint(0x4dbf + id)];
    if (upper === lower) aliases.push('重' + name, name + top, top + top);
    const spellings = [];
    for (const word of [pinyin(id), ...(alternate[id] || [])]) {
      if (/\p{Script=Han}/u.test(word)) {
        aliases.push(word, top + bottom + word);
      } else {
        spellings.push(compact(word), compact(sound[top] + sound[bottom] + word));
        if (upper === lower) spellings.push(compact(word + 'wéi' + sound[top]));
      }
    }
    const pairs = [
      ...[upper,top].flatMap(u => ['上'+u, u+'上', '上卦'+u]),
      ...[lower,bottom].flatMap(l => ['下'+l, l+'下', '下卦'+l])
    ];
    for (const u of [upper,top]) for (const l of [lower,bottom]) {
      pairs.push(u + l, u+'上'+l+'下', '上'+u+'下'+l, l+'下'+u+'上', '下'+l+'上'+u,
        '上卦'+u+'下卦'+l, '下卦'+l+'上卦'+u);
    }
    const fields = [{label:'卦辞', text:g.judgment}, ...g.lines];
    if (g.special) fields.push(g.special);
    return {
      g, aliases:aliases.map(compact), pairs, spellings, phonetic:spellings.map(plain),
      keyword:compact(g.keyword),
      commentaries:commentaries(g).map(p=>({...p,key:compact(p.text)})),
      passages:fields.map(({label,text},i) => ({label,text,index:i-1,key:compact(text)}))
    };
  }
  function passage(row, text) {
    const pos = position.exec(text);
    if (pos) return row.passages[positionIndex[pos[1]] || Number(pos[1])];
    const label = lineLabel.exec(text)?.[1] || (text.startsWith('卦辞') ? '卦辞' : '');
    if (label) {
      const phrase = text.slice(label.length).replace(/^爻辞?/,'');
      return row.passages.find(p => p.label === label && p.key.includes(phrase));
    }
    return row.passages.find(p => p.key === text) || row.passages.find(p => p.key.includes(text));
  }
  // 只把有明确边界的「卦名 + 爻位」或「卦名 + 卦 + 引文」拆开。
  // 例如「同人于野」本身就是引文，不能先剥掉「同人」再查「于野」。
  function scoped(row, text) {
    for (const name of row.aliases) {
      if (!text.startsWith(name)) continue;
      const rest = text.slice(name.length);
      if (commentaryLabel.test(rest) || rest.startsWith('卦辞') || lineLabel.test(rest) || position.test(rest)) return rest;
      if (rest.startsWith('卦')) return rest.slice(1);
    }
    return '';
  }
  function create(book) {
    const catalog = book.map(index);
    function lookup(raw) {
      const text = compact(raw);
      const needle = text.endsWith('卦') && text.length > 1 ? text.slice(0,-1) : text;
      const id = ordinal(raw);
      let match;
      if (!raw) match = () => true;
      else if (!text) return [];
      else if (id !== null) match = row => row.g.id === id;
      else if (text === '上经' || text === '下经') match = row => (row.g.id <= 30) === (text === '上经');
      else if (catalog.some(row => row.aliases.includes(needle))) {
        // 搜索单字卦名时，只返回这个卦，避免被其他经文中的同一个字淹没。
        match = row => row.aliases.includes(needle);
      } else if (catalog.some(row => row.pairs.includes(needle))) {
        match = row => row.pairs.includes(needle);
      } else if (/^\p{Script=Latin}+$/u.test(needle)) {
        const tone = needle.length > 3 ? needle.replace(/gu[aā]$/, '') : needle;
        const key = plain(tone);
        const exact = catalog.some(row => row.spellings.includes(tone));
        const full = catalog.some(row => row.phonetic.includes(key));
        match = row => exact ? row.spellings.includes(tone)
          : full ? row.phonetic.includes(key) : row.phonetic.some(word => word.startsWith(key));
      } else {
        const prefix = /^((?:第|卦序)?(?:\d+|[零〇一二三四五六七八九十两廿卅]+)卦)(.+)$/.exec(text);
        const number = prefix ? ordinal(prefix[1]) : null;
        const search = prefix ? prefix[2] : text;
        const hits = [];
        for (const row of catalog) {
          if (number !== null && row.g.id !== number) continue;
          const phrase = scoped(row, search) || search;
          const entry = commentaryLabel.test(phrase) ? commentary(row,phrase) :
            passage(row,phrase) || commentary(row,phrase);
          const byName = prefix ? row.aliases.includes(phrase.replace(/卦$/, ''))
            : row.aliases.some(s => s.includes(needle));
          if (!entry && !byName && !row.keyword.includes(phrase)) continue;
          // 优先展示整句命中，其他相同等级的结果保持通行卦序。
          const exact = row.keyword === phrase || entry?.key === phrase;
          hits.push({row,entry,exact});
        }
        return hits.sort((a,b) => Number(b.exact) - Number(a.exact));
      }
      return catalog.filter(match).map(row=>({row}));
    }
    // 列表和命中摘录共用一次查询，避免逐张卡片反复搜索完整经文。
    let lastQuery, hits;
    function results(query) {
      const raw = String(query ?? '').trim().normalize('NFKC').replace(/\s/g,'');
      if (raw !== lastQuery) {
        hits = lookup(raw);
        lastQuery = raw;
      }
      return hits;
    }
    function find({query='', part='全部', upper='', lower=''} = {}) {
      const top = compact(upper), bottom = compact(lower), volume = compact(part);
      return results(query).map(hit=>hit.row.g).filter(g => (!top || g.upper === top) && (!bottom || g.lower === bottom)
        && (volume !== '上经' || g.id <= 30) && (volume !== '下经' || g.id > 30));
    }
    function matchText(g, query) {
      const entry = results(query).find(hit=>hit.row.g.id === g.id)?.entry;
      if (!entry) return null;
      const {label,text,index} = entry;
      return {label,text,index};
    }
    // Entering a reading needs an exact pair, never a fuzzy passage match.
    function pair(input) {
      if(typeof input!=='string' || input.length>80)return null;
      const raw=simple(input.normalize('NFKC').replace(/\s/gu,''));
      const parts=raw.split(/(?:之|变为?|→|->|=>)/);
      if(parts.length!==2 || parts.some(s=>!s))return null;
      function exact(s) {
        const number=ordinal(s);
        const name=s.replace(/卦$/,'');
        const found=catalog.filter(row=>number===null?row.aliases.includes(name):row.g.id===number);
        return found.length===1?found[0].g:null;
      }
      const base=exact(parts[0]);
      const next=parts[1]==='静卦'?base:exact(parts[1]);
      return base && next ? [base.id,next.id] : null;
    }
    return {find,matchText,pair};
  }
  const api = {create,pinyin,commentaries};
  root.YiLibrary = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
