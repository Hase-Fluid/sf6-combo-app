// YouTube Data API v3 で 2026.12.17 調整以降のコンボ動画を集め、概要欄のルートを公式データでダメージ照合する
// 使い方: YOUTUBE_API_KEY=... node tools/collect_youtube.js [out.json]
const fs=require('fs'),path=require('path');
require(path.join(__dirname,'..','engine.js'));
const E=globalThis.SF6Engine;
const FD=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','framedata.json'),'utf8'));
const KEY=process.env.YOUTUBE_API_KEY;
if(!KEY){console.error('YOUTUBE_API_KEY がありません');process.exit(2)}
const AFTER='2026-12-17T03:00:00Z';
const CHARS=(process.env.CHARS||'alex,jp,rashid,deejay').split(',');
const API='https://www.googleapis.com/youtube/v3/';
async function get(ep,params){const u=API+ep+'?'+new URLSearchParams({...params,key:KEY});const r=await fetch(u);if(!r.ok)throw new Error(ep+' '+r.status+' '+(await r.text()).slice(0,200));return r.json()}
(async()=>{
  const out=[];
  for(const c of CHARS){
    const name=FD.chars[c].name,mv=E.prepare(FD.chars[c]);
    const ids=new Set();
    for(const q of [`スト6 ${name} コンボ`,`SF6 ${name} combo`]){
      let token='';
      for(let page=0;page<2;page++){
        const s=await get('search',{part:'id',q,type:'video',publishedAfter:AFTER,maxResults:50,order:'date',...(token?{pageToken:token}:{})});
        s.items.forEach(i=>ids.add(i.id.videoId));token=s.nextPageToken;if(!token)break;
      }
    }
    const list=[...ids];
    for(let i=0;i<list.length;i+=50){
      const v=await get('videos',{part:'snippet',id:list.slice(i,i+50).join(',')});
      for(const it of v.items){
        const sn=it.snippet;if(new Date(sn.publishedAt)<new Date(AFTER))continue;
        const rs=E.checkText(sn.title+'\n'+sn.description,mv);
        for(const r of rs){
          const m=r.verify&&r.verify.match;
          out.push({char:c,url:'https://www.youtube.com/watch?v='+it.id,date:sn.publishedAt,channel:sn.channelTitle,route:r.route,stated:r.dmg,calc:r.calc,miss:r.miss,match:m||null,steps:m?r.steps.map(s=>({i:s.m.i,dr:s.drBefore?1:0,raw:s.raw?1:0})):null,name:r.steps.map(s=>s.m.n.replace(/（.*$/,'')).join('>').slice(0,60)});
        }
      }
    }
    console.error(c,list.length,'videos');
  }
  fs.writeFileSync(process.argv[2]||'youtube-candidates.json',JSON.stringify(out,null,1));
  console.error('routes',out.length,'matched',out.filter(x=>x.match).length);
})().catch(e=>{console.error(e.message);process.exit(1)});
