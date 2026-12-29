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
  const variants = {
    訟:'讼', 師:'师', 風:'风', 謙:'谦', 隨:'随', 蠱:'蛊', 臨:'临', 觀:'观',
    賁:'贲', 剝:'剥', 復:'复', 無:'无', 頤:'颐', 過:'过', 離:'离', 恆:'恒',
    遯:'遁', 壯:'壮', 晉:'晋', 損:'损', 漸:'渐', 歸:'归', 豐:'丰', 兌:'兑',
    渙:'涣', 節:'节', 濟:'济', 為:'为', 爲:'为', 澤:'泽', 習:'习', 昇:'升',
    潛:'潜', 龍:'龙', 見:'见', 貞:'贞', 飛:'飞', 應:'应', 終:'终',
    黃:'黄', 厲:'厉', 閉:'闭', 載:'载', 進:'进', 實:'实', 經:'经', 兩:'二',
    // 只在索引中折叠经文常见字形，展示时保留底本原字（如「牀」）。
    辭:'辞', 與:'与', 醜:'丑', 叢:'丛', 東:'东', 喪:'丧', 亂:'乱', 爭:'争',
    於:'于', 虧:'亏', 雲:'云', 親:'亲', 億:'亿', 僕:'仆', 從:'从', 儀:'仪',
    眾:'众', 衆:'众', 傾:'倾', 興:'兴', 茲:'兹', 養:'养', 內:'内', 馮:'冯',
    決:'决', 減:'减', 幾:'几', 擊:'击', 則:'则', 創:'创', 動:'动', 勞:'劳',
    勢:'势', 華:'华', 協:'协', 衛:'卫', 發:'发', 變:'变', 號:'号', 後:'后',
    啟:'启', 啞:'哑', 園:'园', 國:'国', 堅:'坚', 處:'处', 婦:'妇', 寧:'宁',
    寵:'宠', 宮:'宫', 賓:'宾', 爾:'尔', 屍:'尸', 屨:'屦', 歲:'岁', 鞏:'巩',
    帥:'帅', 帶:'带', 幹:'干', 並:'并', 慶:'庆', 牀:'床', 廬:'庐', 廟:'庙',
    開:'开', 異:'异', 棄:'弃', 張:'张', 徵:'征', 禦:'御', 憂:'忧', 懷:'怀',
    惡:'恶', 惻:'恻', 驚:'惊', 慍:'愠', 戔:'戋', 戰:'战', 戶:'户', 執:'执',
    揚:'扬', 護:'护', 攣:'挛', 據:'据', 攢:'攒', 敵:'敌', 斷:'断', 舊:'旧',
    時:'时', 晝:'昼', 顯:'显', 機:'机', 殺:'杀', 來:'来', 楊:'杨', 棟:'栋',
    橈:'桡', 匯:'汇', 彙:'汇', 塗:'涂', 漣:'涟', 淵:'渊', 瀆:'渎', 滅:'灭',
    靈:'灵', 災:'灾', 牽:'牵', 獨:'独', 獄:'狱', 瑣:'琐', 甕:'瓮', 疇:'畴',
    碩:'硕', 積:'积', 窺:'窥', 係:'系', 繫:'系', 約:'约', 納:'纳', 紛:'纷',
    紱:'绂', 細:'细', 綁:'绑', 繞:'绕', 維:'维', 罷:'罢', 羣:'群', 膚:'肤',
    勝:'胜', 臘:'腊', 輿:'舆', 捨:'舍', 艱:'艰', 莧:'苋', 蘇:'苏', 薦:'荐',
    藥:'药', 獲:'获', 穫:'获', 虛:'虚', 雖:'虽', 視:'视', 覿:'觌', 觸:'触',
    譽:'誉', 讓:'让', 誡:'诫', 說:'说', 説:'说', 謂:'谓', 豶:'豮', 貝:'贝',
    負:'负', 敗:'败', 貫:'贯', 貳:'贰', 資:'资', 齎:'赍', 賞:'赏', 躍:'跃',
    躋:'跻', 車:'车', 輪:'轮', 輔:'辅', 輻:'辐', 達:'达', 遷:'迁', 遠:'远',
    違:'违', 連:'连', 遲:'迟', 遺:'遗', 鄰:'邻', 鉉:'铉', 錯:'错', 錫:'锡',
    長:'长', 門:'门', 問:'问', 閒:'闲', 閑:'闲', 聞:'闻', 闃:'阒', 陰:'阴',
    階:'阶', 陸:'陆', 隕:'陨', 險:'险', 頂:'顶', 順:'顺', 須:'须', 鬚:'须',
    頰:'颊', 頻:'频', 顒:'颙', 顛:'颠', 飲:'饮', 飾:'饰', 饋:'馈', 馬:'马',
    驅:'驱', 魚:'鱼', 鮒:'鲋', 鳥:'鸟', 鳴:'鸣', 鴻:'鸿', 鶴:'鹤', 龜:'龟'
  };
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
    return String(s ?? '').normalize('NFKC').toLowerCase()
      .replace(/[\s\p{P}]/gu, '').replace(/[\u3400-\u9fff]/gu, c => variants[c] || c);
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
      if (rest.startsWith('卦辞') || lineLabel.test(rest) || position.test(rest)) return rest;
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
          const entry = passage(row,phrase);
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
    return {find,matchText};
  }
  const api = {create,pinyin};
  root.YiLibrary = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
