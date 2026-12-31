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
  // The full result, excerpts and posters already show the two judgments
  // and the moving lines. Four or five changes also select lines of 之卦.
  function nextLines(reading) {
    return priorities(reading).items.filter(ref=>ref.g===reading.next && ref.line);
  }
  function focusTitle(reading) {
    const {title,items}=priorities(reading);
    const refs=items.map(({g,line})=>g.name+' · '+(line?line.label:'卦辞'));
    return title+'（'+refs.join('、')+'）';
  }
  function summary(reading, numbers, topic='general') {
    const {base,next,moving,special}=reading;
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
    if (next) {
      lines.push('之卦 · 第 '+next.id+' 卦　'+next.judgment, '卦辞大意　'+next.meaning, '生活提示　'+next.guide);
      for(const {line} of nextLines(reading)) {
        lines.push('之卦未变爻 · '+line.label+'　'+line.text,'白话　'+line.guide);
      }
      lines.push('取辞参考　'+focusTitle(reading));
    }
    lines.push((Object.hasOwn(scenarios,topic) ? scenarios[topic] : '综合')+'　'+ passage(base,topic),'仅供《周易》阅读与自省。');
    return lines.join('\n\n');
  }
  function relatives(g, book) {
    const find = bits => book.find(h=>h.bits===bits);
    const b=g.bits;
    return [find(b.slice(1,4)+b.slice(2,5)),find([...b].map(x=>1-x).join('')),find([...b].reverse().join(''))];
  }
  // The step-by-step guide and the full reading share one set of references.
  // Index -1 is a judgment, 0..5 are lines and 6 is a separate Qian/Kun text.
  function priorities({base,next,moving,special}) {
    const fixed=[0,1,2,3,4,5].filter(i=>!moving.includes(i));
    const ref=(g,index=-1)=>({g,index,line:index===6?g.special:g.lines[index]});
    const pick=(title,...items)=>({title,items});
    switch(moving.length) {
      case 0:return pick('静卦，读本卦卦辞',ref(base));
      case 1:return pick('一爻动，读本卦动爻',ref(base,moving[0]));
      case 2:return pick('二爻动，先看本卦较上的动爻，再对照另一爻',ref(base,moving[1]),ref(base,moving[0]));
      case 3:return pick('三爻动，对读两卦卦辞',ref(base),ref(next));
      case 4:return pick('四爻动，读之卦两条未变爻，以下爻为主',...fixed.map(i=>ref(next,i)));
      case 5:return pick('五爻动，读之卦未变的一爻',ref(next,fixed[0]));
      case 6:return special?pick('六爻皆动，读'+base.name+'卦'+special.label,ref(base,6)):
        pick('六爻皆动，读之卦卦辞',ref(next));
    }
  }
  function selection(reading) {
    const {title,items}=priorities(reading);
    return [title,...items.map(({g,line,index})=>!line?g.judgment:index===6?line.text:
      g.name+' · '+line.label+'　'+line.text)];
  }
  function position(g,i){
    if(i===6)return g.name+'卦的附辞，六爻全部变化时参读。它不占第七个爻位。';
    const group=i<3?'下卦'+g.lower:'上卦'+g.upper;
    const level=['最下方','中间','最上方'][i%3];
    const role=['从这里起步，留心最初的迹象。','处在下卦的中位，可以观察内部如何协调。',
      '下卦到此结束，再往上就进入上卦。','刚进入上卦，留意处境发生了什么变化。',
      '处在上卦的中位，可以想想如何统筹各方。','全卦到此结束，回看事情怎样收尾。'][i];
    return g.lines[i].label+'是'+(g.bits[i]==='1'?'阳爻':'阴爻')+'，在'+group+'的'+level+'。'+role;
  }
  // Rendering frames change one stroke at a time. Intermediate diagrams are
  // never treated as a new reading or written into the user's six numbers.
  function frames({base,moving}){
    const bits=[...base.bits], steps=[{bits:base.bits,index:null}];
    for(const index of moving){
      bits[index]=bits[index]==='1'?'0':'1';
      steps.push({bits:bits.join(''),index});
    }
    return steps;
  }
  const api = {scenarios,passage,terms,summary,relatives,selection,priorities,position,frames,nextLines,focusTitle};
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.YiReading=api;
})(globalThis);
