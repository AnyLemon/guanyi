/* Pure helpers shared by the page, print view and tests. No question text enters this module. */
(function (root) {
  'use strict';
  const scenarios = { general:'综合', work:'事业工作', love:'感情婚恋', relation:'人际关系', study:'学业考试', family:'家庭生活', growth:'个人成长', team:'合作创业', choice:'日常选择' };
  function passage(g, topic) {
    return Object.hasOwn(g.scenarios, topic) ? g.scenarios[topic] : g.question;
  }
  function terms(text, vocabulary) {
    const dict = Object.keys(vocabulary).filter(Boolean).sort((a,b) => b.length-a.length);
    const start = text.indexOf('：') + 1;
    const tokens = [];
    let pos = start, literal = text.slice(0,start);
    while (pos < text.length) {
      const match = dict.find(key => text.startsWith(key,pos));
      if (!match) { literal+=text[pos++]; continue; }
      if (literal) tokens.push({text:literal});
      literal='';
      tokens.push({text:match,meaning:vocabulary[match]});
      pos += match.length;
    }
    if (literal) tokens.push({text:literal});
    return tokens;
  }
  function summary({base,next,moving,special}, numbers, topic='general') {
    const lines = [
      '观易 · '+base.fullName+(next?' 之 '+next.fullName:'（静卦）'),
      '初爻至上爻　'+numbers.join(' '),
      '本卦 · 第 '+base.id+' 卦　'+base.judgment,
      '卦辞大意　'+base.meaning, '生活提示　'+base.guide
    ];
    if (special) lines.push(special.label+'　'+special.text, '白话　'+special.guide);
    for (const i of moving) {
      const line = base.lines[i];
      lines.push('动爻 · '+line.label+'　'+line.text, '白话　'+line.guide);
    }
    if (next) lines.push('之卦 · 第 '+next.id+' 卦　'+next.judgment, '卦辞大意　'+next.meaning, '生活提示　'+next.guide);
    lines.push((Object.hasOwn(scenarios,topic) ? scenarios[topic] : '综合')+'　'+ passage(base,topic),'仅供《周易》阅读与自省。');
    return lines.join('\n\n');
  }
  function relatives(g, book) {
    const find = bits => book.find(h=>h.bits===bits);
    const b=g.bits;
    return [find(b.slice(1,4)+b.slice(2,5)),find([...b].map(x=>1-x).join('')),find([...b].reverse().join(''))];
  }
  function selection({base,next,moving,special}) {
    const fixed=[0,1,2,3,4,5].filter(i=>!moving.includes(i));
    const quote=(g,i)=> g.name+' · '+ (i===undefined ? g.judgment : g.lines[i].label+'　'+g.lines[i].text);
    switch(moving.length) {
      case 0: return ['静卦，读本卦卦辞',base.judgment];
      case 1: return ['一爻动，读本卦动爻',quote(base,moving[0])];
      case 2: return ['二爻动，先看本卦较上的动爻，再对照另一爻',...moving.slice().reverse().map(i=>quote(base,i))];
      case 3: return ['三爻动，对读两卦卦辞',base.judgment,next.judgment];
      case 4: return ['四爻动，读之卦两条未变爻，以下爻为主',...fixed.map(i=>quote(next,i))];
      case 5: return ['五爻动，读之卦未变的一爻',quote(next,fixed[0])];
      case 6: return special ? ['六爻皆动，读'+base.name+'卦'+special.label,special.text] : ['六爻皆动，读之卦卦辞',next.judgment];
    }
  }
  const api = {scenarios,passage,terms,summary,relatives,selection};
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.YiReading=api;
})(globalThis);
