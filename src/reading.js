/* Pure helpers shared by the page, print view and tests. No question text enters this module. */
(function (root) {
  'use strict';
  const scenarios = { general:'综合', work:'工作学习', relation:'人际相处', choice:'日常选择' };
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
  const api = {scenarios,passage,terms,summary};
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.YiReading=api;
})(globalThis);
