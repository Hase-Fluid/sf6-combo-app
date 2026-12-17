// スト6 コンボ計算・自動生成エンジン（公式フレームデータ 2026.12.17 update 用）
(function(root){
const SAMIN={1:30,2:40,3:50,ca:50};
const SACOST={1:1,2:2,3:3,ca:3};
const int=s=>{const m=String(s||'').replace(/[－−]/g,'-').match(/-?\d+/);return m?+m[0]:null};

// 技データの整形：フレーム・キャンセル・派生・リソースを読み取る
function prepare(ch){
  const raw=ch.moves.map(m=>({...m}));
  const out=[];
  for(const m of raw){
    const r={...m};
    r.base=m.n.replace(/[（(].*$/,'').replace(/^(\[[^\]]*\]|【[^】]*】)\s*/,'').trim();
    const tag=(m.n.match(/^(\[[^\]]*\]|【[^】]*】)/)||[])[1];
    if(tag)r.res=tag.replace(/[\[\]【】]/g,'');
    r.S=int(m.su);
    const act=String(m.act||'');
    r.oh=/^D/.test(m.oh)?'D':int(m.oh);
    r.air=/着地/.test(m.rec||'')||/空中判定/.test(m.note||'')&&!/空中判定の打撃/.test(m.note||'');
    r.jump=/ジャンプ中に|前ジャンプ中に|垂直ジャンプ中に/.test(m.n)||/^ジャンプ/.test(m.n);
    r.deriv=(m.n.match(/（([^（）]*?)中に）/)||[])[1]||null;
    r.stage=int((m.n.match(/（(\d)段目）/)||[])[1]);
    r.tc=(r.stage>=2)||((m.btn||'').replace(/ホールド/g,'').length>=3)||/^ジラント/.test(m.n);
    const cx=String(m.cx||'');
    r.cC=/C/.test(cx);
    r.cSA=/SA3/.test(cx)?3:/SA2/.test(cx)?2:/SA/.test(cx)||r.cC?1:0;
    if(/^※SA3/.test(cx)){r.cSA=3}
    r.chain=/連打キャンセル対応/.test(m.note||'');
    const pc=(m.note||'').match(/パニッシュカウンター時\+(\d+)F/);
    if(pc)r.pcPlus=+pc[1];
    r.toStance=/ブレイカー・スタンスに派生可能/.test(m.note||'')?'ブレイカー・スタンス':null;
    if(m.sec==='共通システム'&&!/ドライブインパクト/.test(m.n))r.sys=1;
    out.push(r);
  }
  return attachFrames(out);
}

// 生データの行から持続・硬直・全体を取る（parse_fd の i で引く）
function attachFrames(moves){
  for(const m of moves){
    const act=m.act||'',rec=m.rec||'';
    const a=act.match(/^(\d+)-(\d+)/);
    m.a1=a?+a[2]:m.S;
    m.tot=/全体/.test(rec)?int(rec):null;
    m.R=/全体|着地/.test(rec)?null:int(rec);
    // ヒット後の残り硬直（相手側）：攻撃側の残り動作 + ヒット硬直差
    if(typeof m.oh==='number'&&m.S){
      if(m.R!=null)m.rem=(m.a1-m.S)+m.R+m.oh;
      else if(m.tot!=null)m.rem=(m.tot-m.S)+m.oh;
    }
    // ダウンする技でも、キャンセルでSA等をつなぐ猶予として持続+硬直の一部を使う
    if(m.oh==='D'&&m.S&&m.R!=null)m.remD=(m.a1-m.S)+m.R;
  }
  // 派生（スタンス等）の受付開始F
  for(const m of moves){
    if(m.d===0&&m.note){
      const k=m.note.match(/(\d+)F?(?:-\d+F?)?(?:目)?から[^。]*?(派生|キャンセル)/)||m.note.match(/(\d+)-\d+F\s*[^\d]*?専用技へ派生可/);
      if(k)m.dDelay=+k[1];
    }
  }
  return moves;
}

// ダメージ計算（技単位の補正）
// steps: [{m, how}] how = 'start'|'link'|'cancel'|'chain'|'dr'|'deriv'
function damage(steps,ctx){
  let k=0,st1=0,sumC=0,imm=0,dr=1,total=0,rows=[];
  const pp=ctx.start==='pp'?0.5:1,pc=ctx.start==='pc'||ctx.start==='pp',ch=ctx.start==='ch';
  let prevSp=false;
  for(const s of steps){
    const m=s.m;
    if(s.drBefore&&k>0)dr=0.85;
    if(!m.d){prevSp=!!m.sp;rows.push({n:m.n,how:s.how,d:0,s:null});continue}
    k++;
    let T=0;
    if(k===1)st1=m.st||0;else T=(st1?st1:(k>=3?10:0))+sumC;
    if(m.imm&&k>1&&(!m.immSp||prevSp))imm+=m.imm;
    T=Math.min(T+imm,90);
    let sc=(100-T)*dr*pp;
    if(m.sa)sc=Math.max(sc,SAMIN[m.sa]);
    let mult=1;
    if(k===1&&!m.sa)mult=m.th?(pc?1.7:1):((ch||pc)?1.2:1);
    const d=Math.floor(m.d*sc/100*mult);
    total+=d;
    rows.push({n:m.n,how:s.how,d,s:Math.round(sc*10)/10,mult,dr:s.drBefore});
    if(k>=2)sumC+=Math.max(10,m.c||10);
    prevSp=!!m.sp;
  }
  return {total,rows};
}

// 使える技の集合
function pools(moves,ctx){
  const ok=m=>!m.jump&&!m.sys&&!m.th&&m.S&&m.d>0&&(!m.res||ctx.res?.[m.res])&&!m.tc&&!/ホールドMAX/.test(m.n)&&!(m.sa==='ca'&&!ctx.ca)&&!m.deriv;
  return {
    normals:moves.filter(m=>ok(m)&&(m.sec==='通常技'||m.sec==='特殊技')&&!m.sa),
    specials:moves.filter(m=>ok(m)&&m.sec==='必殺技'),
    supers:moves.filter(m=>ok(m)&&m.sa),
    stances:moves.filter(m=>m.d===0&&m.dDelay&&(m.sec==='必殺技'||m.sec==='特殊技')&&!m.jump&&(!m.res||ctx.res?.[m.res])),
    derivs:moves.filter(m=>m.deriv&&m.S&&m.d>0&&!m.jump&&(!m.res||ctx.res?.[m.res])),
  };
}

// 自動生成：つながる候補を幅優先＋上位保持で探す
function generate(moves,ctx,opt={}){
  const P=pools(moves,ctx);
  const maxLen=opt.maxLen||7,beam=opt.beam||400;
  const startAdv=ctx.start==='ch'?2:(ctx.start==='pc'||ctx.start==='pp')?4:0;
  const results=[];
  const cost=st=>({drive:st.drive,sa:st.sa});
  // 状態：steps, rem(残り硬直, null=続かない), last(最後の技), drive, sa, drs, usedSA
  let frontier=[];
  const starters=[...P.normals,...P.specials,...(opt.saStart?P.supers:[])];
  for(const m of starters){
    if(m.od&&ctx.drive<2)continue;
    const st={steps:[{m,how:'start'}],drive:m.od?2:0,sa:0,last:m};
    st.rem=remAfter(m,startAdv+(ctx.start==='pc'||ctx.start==='pp'?(m.pcPlus||0):0),false);
    push(st);
  }
  // 生ラッシュ始動
  if(ctx.drive>=1&&!ctx.bo&&opt.rawDR!==false){
    for(const m of P.normals){
      const st={steps:[{m,how:'start',rawDR:true}],drive:1,sa:0,last:m,rawDR:1};
      st.rem=remAfter(m,startAdv+4,false);
      push(st);
    }
  }
  function remAfter(m,plus,drBoost){
    const p=plus+(drBoost?4:0);
    if(typeof m.oh==='number'&&m.rem!=null)return {link:m.oh+p,cancel:m.rem+p};
    if(m.oh==='D'&&m.remD!=null)return {link:null,cancel:null,sa:m.remD+p};
    return {link:null,cancel:null};
  }
  function push(st){
    const r=damage(st.steps,ctx);st.dmg=r.total;
    if(st.drive<=ctx.drive&&st.sa<=ctx.sa&&!(ctx.bo&&st.drive>0))results.push(st);
  }
  function key(st){return st.steps.map(s=>s.m.i+(s.drBefore?'r':'')).join('>')}
  frontier=results.slice();
  for(let depth=1;depth<maxLen;depth++){
    const next=[];
    for(const st of frontier){
      if(st.ended)continue;
      const L=st.last,R=st.rem||{};
      const lastHow=st.steps[st.steps.length-1].how;
      const add=(m,how,extra={})=>{
        const drive=st.drive+(m.od?2:0)+(extra.dr?3:0);
        const sa=st.sa+(m.sa?SACOST[m.sa]:0);
        if(drive>ctx.drive||sa>ctx.sa||(ctx.bo&&drive>0))return;
        if(m.sa&&st.steps.some(s=>s.m.sa))return;
        const ns={steps:[...st.steps,{m,how,drBefore:!!extra.dr}],drive,sa,last:m,ended:!!m.sa};
        ns.rem=m.sa?{}:remAfter(m,0,extra.dr&&!m.sp);
        push(ns);next.push(ns);
      };
      const isNormal=L.sec==='通常技'||L.sec==='特殊技';
      // 目押し
      if(R.link!=null)for(const m of [...P.normals,...P.specials,...P.supers])if(m.S<=R.link)add(m,'link');
      // 連打キャンセル
      if(L.chain&&R.cancel!=null)for(const m of P.normals)if(m.chain&&m.S<=R.cancel)add(m,'chain');
      // 必殺技キャンセル
      if(isNormal&&L.cC&&R.cancel!=null)for(const m of P.specials)if(m.S<=R.cancel)add(m,'cancel');
      // SAキャンセル
      const saWin=R.cancel!=null?R.cancel:R.sa;
      if(L.cSA&&saWin!=null)for(const m of P.supers){const lv=m.sa==='ca'?3:+m.sa;if(lv>=L.cSA&&(lv===3||!L.sp||L.od&&lv>=2)&&m.S<=saWin)add(m,'cancel')}
      // キャンセルドライブラッシュ（攻撃は10F目から、通常技は+4F）
      if(isNormal&&L.cC&&R.cancel!=null&&!ctx.bo)for(const m of [...P.normals])if(9+m.S<=R.cancel)add(m,'dr',{dr:true});
      // スタンス・派生
      if(R.cancel!=null){
        for(const s of P.stances){
          const enter=(s.sec==='必殺技'&&isNormal&&L.cC)||(L.toStance&&s.base===L.toStance);
          if(!enter)continue;
          for(const m of P.derivs){
            if(!m.deriv||!m.deriv.startsWith(s.base))continue;
            if((s.dDelay-1)+m.S<=R.cancel)add(m,'deriv',{via:s});
          }
        }
      }
    }
    // 上位を残す
    const seen=new Set();
    next.sort((a,b)=>b.dmg-a.dmg);
    frontier=[];
    for(const s of next){const k=key(s);if(seen.has(k))continue;seen.add(k);frontier.push(s);if(frontier.length>=beam)break}
    if(!frontier.length)break;
  }
  // 重複除去・並べ替え
  const seen=new Set(),uniq=[];
  results.sort((a,b)=>b.dmg-a.dmg);
  for(const r of results){const k=key(r);if(seen.has(k))continue;seen.add(k);uniq.push(r)}
  return uniq;
}

root.SF6Engine={prepare,attachFrames,damage,generate,SAMIN,SACOST};
})(typeof window!=='undefined'?window:globalThis);

// 表記からルートを読む（例：「中足＞ラッシュ＞立ち強P＞ODマシンガンアッパー＞SA3」）
(function(root){
const E=root.SF6Engine;
const Z=s=>s.normalize('NFKC').replace(/\s+/g,'');
const STR={'弱':'弱','中':'中','強':'強','L':'弱','M':'中','H':'強','小':'弱','大':'強'};
function normalTok(t){
  t=Z(t);
  const alias={'中足':'しゃがみ中K','大足':'しゃがみ強K','小足':'しゃがみ弱K','中P':null};
  if(alias[t])return alias[t];
  let m=t.match(/^(屈|しゃがみ|2|立ち|立|5|近|遠)?(弱|中|強|小|大|L|M|H)(P|K|パンチ|キック)$/i);
  if(m){const pos=/屈|しゃがみ|2/.test(m[1]||'')?'しゃがみ':'立ち';const s=STR[m[2].toUpperCase()]||STR[m[2]];const b=/P|パンチ/i.test(m[3])?'P':'K';return pos+s+b}
  m=t.match(/^(j|J|ジャンプ|垂直J|前J)(弱|中|強|L|M|H)(P|K)$/);
  if(m)return 'ジャンプ'+(STR[m[2]])+m[3];
  return null;
}
function parseRoute(text,moves){
  const toks=String(text).split(/[>＞→⇒、,]|\s>\s/).map(s=>s.trim()).filter(Boolean);
  const steps=[];let dr=false,raw=false,miss=[];
  for(let tok of toks){
    const t=Z(tok);
    if(/^(生ラッシュ|生DR|ドライブラッシュ始動)$/i.test(t)){raw=true;continue}
    if(/^(ラッシュ|DR|キャンセルラッシュ|CR|DRC|パリィラッシュ)$/i.test(t)){dr=true;continue}
    let cand=null;
    const nt=normalTok(t);
    if(nt)cand=moves.find(m=>Z(m.n).startsWith(nt));
    if(!cand){
      const sa=t.match(/^(SA[123]|CA)/i);
      if(sa)cand=moves.find(m=>m.sa&&Z(m.n).toUpperCase().startsWith(sa[1].toUpperCase()));
    }
    if(!cand){
      // 必殺技：強さ＋名前の部分一致
      const sm=t.match(/^(OD|EX|弱|中|強|L|M|H)?(.+)$/i);const st=sm[1]?(/OD|EX/i.test(sm[1])?'OD':STR[sm[1].toUpperCase()]||STR[sm[1]]):null;const nm=sm[2];
      const pool=moves.filter(m=>m.d>0&&Z(m.n).includes(nm));
      cand=pool.find(m=>st?Z(m.n).startsWith(st):!/^(OD|弱|中|強)/.test(Z(m.n)))||pool.find(m=>st?Z(m.n).startsWith(st):Z(m.n).startsWith('強'))||pool[0]||null;
    }
    if(!cand){miss.push(tok);continue}
    steps.push({m:cand,drBefore:dr&&steps.length>0,raw:raw&&steps.length===0,rawDR:raw&&steps.length===0,how:'x'});dr=false;raw=false;
  }
  return {steps,miss};
}
// 表記ダメージとの照合：どの始動条件でも一致すれば最新版で成立と判断
function verifyDamage(steps,stated){
  const out=[];
  for(const start of ['hit','ch','pc']){const d=E.damage(steps,{start}).total;out.push({start,d,ok:Math.abs(d-stated)<=Math.max(10,stated*0.005)})}
  return {match:out.find(x=>x.ok)||null,all:out};
}
E.parseRoute=parseRoute;E.verifyDamage=verifyDamage;
})(typeof window!=='undefined'?window:globalThis);

// 文章からコンボ表記と記載ダメージを拾う（Xの本文、YouTube概要欄など）
(function(root){
const E=root.SF6Engine;
function extractRoutes(text){
  const out=[];
  for(let line of String(text).split(/\r?\n/)){
    line=line.normalize('NFKC').trim();
    if(!/[>→⇒]/.test(line))continue;
    let dmg=null;
    const m=line.match(/(\d{3,5})\s*(?:ダメ(?:ージ)?|dmg|damage)/i)||line.match(/[(（\[【]\s*(\d{3,5})\s*[)）\]】]\s*$/)||line.match(/[:：=]\s*(\d{3,5})\s*$/)||line.match(/\s(\d{3,5})\s*$/);
    if(m)dmg=+m[1];
    let route=line.replace(/^\s*(\d{1,2}:\d{2}(?::\d{2})?|[・\-*●■◆▶︎]|\d+[.)．）])\s*/,'').replace(/[(（\[【]?\s*\d{3,5}\s*(ダメ(ージ)?|dmg|damage)?\s*[)）\]】]?\s*$/i,'').trim();
    route=route.replace(/^[^>→⇒]*?[:：]\s*(?=\S+\s*[>→⇒])/,'').replace(/[:：=\s]+$/,'');
    out.push({route,dmg,line});
  }
  return out;
}
// 抽出→解析→照合をまとめて
function checkText(text,moves){
  return extractRoutes(text).map(r=>{
    const p=E.parseRoute(r.route.replace(/→|⇒/g,'>'),moves);
    const v=r.dmg&&p.steps.length&&!p.miss.length?E.verifyDamage(p.steps,r.dmg):null;
    return {...r,steps:p.steps,miss:p.miss,verify:v,calc:p.steps.length?E.damage(p.steps,{start:'hit'}).total:null};
  });
}
E.extractRoutes=extractRoutes;E.checkText=checkText;
})(typeof window!=='undefined'?window:globalThis);
