"use strict";
const $=id=>document.getElementById(id);
const fmt=n=>Number(n).toLocaleString('en-US');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const filters=['group','region','monkey','hemisphere','broad','anno'];
const palette={'L2/3':'#d59212','L2/3/4':'#efcc57','L3/4':'#ca4a18','L4':'#bd64a0','L4/5':'#8a469d','L5':'#55a5d2','L5/6':'#346fa7','L6':'#339777','LP':'#327ba3','RP':'#d97841','GLUT':'#327ba3','GABA':'#d97841','Other':'#777e88'};
let cells=[],selected=[],columns=[],geneNames=[],geneGroups=[],manifest={},page=0,geneRows=[],active='overview',counts=[],scales=null,pendingGene=0;
const get=async path=>{const r=await fetch(path);if(!r.ok)throw new Error('Unable to load '+path);return r.json()};
function color(v){if(palette[v])return palette[v];let hash=0;for(const c of String(v))hash=(hash*31+c.charCodeAt(0))|0;return 'hsl('+((hash>>>0)%360)+' 61% 43%)'}
function options(id,vals,initial){$(id).innerHTML='<option value="">All</option>'+vals.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('');$(id).value=initial||''}
function match(r){return filters.every(k=>!$(k).value||r[k]===$(k).value)}
function csv(name,rows){if(!rows.length)return;const keys=Object.keys(rows[0]);const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const blob=new Blob([keys.map(q).join(',')+'\n'+rows.map(r=>keys.map(k=>q(r[k])).join(',')).join('\n')],{type:'text/csv;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function table(id,rows,keys){$(id).innerHTML='<thead><tr>'+keys.map(k=>'<th>'+esc(k)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+keys.map(k=>'<td>'+esc(r[k])+'</td>').join('')+'</tr>').join('')+'</tbody>'}
function tally(rows,key){const map=new Map();for(const r of rows){const k=r[key];if(!map.has(k))map.set(k,{name:k,LP:0,RP:0,n:0});const v=map.get(k);v.n++;if(r.hemisphere==='LP'||r.hemisphere==='RP')v[r.hemisphere]++}return [...map.values()].sort((a,b)=>b.n-a.n)}
function bars(id,rows,split,click){const max=Math.max(1,...rows.map(r=>r.n));$(id).innerHTML=rows.map(r=>'<div class="barrow">'+(click?'<button data-region="'+esc(r.name)+'">'+esc(r.name)+'</button>':'<span>'+esc(r.name)+'</span>')+'<div class="track">'+(split?'<div class="lp" style="width:'+100*r.LP/max+'%"></div><div class="rp" style="width:'+100*r.RP/max+'%"></div>':'<div class="other" style="background:'+color(r.name)+';width:'+100*r.n/max+'%"></div>')+'</div><span>'+fmt(r.n)+'</span></div>').join('');
 if(split)$(id).insertAdjacentHTML('afterbegin','<p><i class="lp"></i> LP &nbsp; <i class="rp"></i> RP</p>');
 if(click)$(id).querySelectorAll('button').forEach(b=>b.onclick=()=>{$('region').value=b.dataset.region;update()});
}
function update(){
 selected=cells.filter(match);page=0;$('selected').textContent=fmt(selected.length);
 const regbase=cells.filter(r=>filters.filter(k=>k!=='region').every(k=>!$(k).value||r[k]===$(k).value));
 bars('regionbars',tally(regbase,'region'),true,true);bars('annobars',tally(selected,'anno'),false,false);
 const map=new Map();for(const r of selected){const k=[r.region,r.monkey,r.hemisphere,r.group,r.platform].join('|');if(!map.has(k))map.set(k,{region:r.region,monkey:r.monkey,hemisphere:r.hemisphere,group:r.group,platform:r.platform,n:0});map.get(k).n++}
 counts=[...map.values()].sort((a,b)=>a.region.localeCompare(b.region)||a.monkey.localeCompare(b.monkey)||a.hemisphere.localeCompare(b.hemisphere));
 table('sampletable',counts,['region','monkey','hemisphere','group','platform','n']);if(active==='cells'){draw();cellPage()}if($('geneinput').value&&active==='gene')queryGene();
}
function cellPage(){const start=page*30;table('celltable',selected.slice(start,start+30),['region','monkey','hemisphere','anno','cluster']);$('page').textContent=selected.length?String(page+1)+' / '+Math.ceil(selected.length/30):'0 / 0';$('prev').disabled=page<=0;$('next').disabled=start+30>=selected.length}
function draw(){const c=$('umap'),ctx=c.getContext('2d');const w=c.width,h=c.height;ctx.clearRect(0,0,w,h);let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;for(const r of cells){minX=Math.min(minX,r.x);maxX=Math.max(maxX,r.x);minY=Math.min(minY,r.y);maxY=Math.max(maxY,r.y)}const s=Math.min((w-60)/(maxX-minX),(h-60)/(maxY-minY));scales={x:v=>(w-(maxX-minX)*s)/2+(v-minX)*s,y:v=>(h+(maxY-minY)*s)/2-(v-minY)*s};
 ctx.fillStyle='#d9dfe5';for(const r of cells)ctx.fillRect(scales.x(r.x),scales.y(r.y),1.5,1.5);const key=$('colorby').value;const grouped=new Map();for(const r of selected){const k=r[key];if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(r)}for(const [k,rs] of grouped){ctx.fillStyle=color(k);for(const r of rs)ctx.fillRect(scales.x(r.x),scales.y(r.y),2.1,2.1)}$('legend').innerHTML=[...grouped.keys()].sort().map(v=>'<span><i style="background:'+color(v)+'"></i>'+esc(v)+'</span>').join('');$('plotnote').textContent=fmt(selected.length)+' / '+fmt(cells.length)+' nuclei highlighted · '+manifest.umap;
}
$('umap').onpointermove=e=>{if(!scales)return;const c=$('umap'),r=c.getBoundingClientRect(),x=(e.clientX-r.left)*c.width/r.width,y=(e.clientY-r.top)*c.height/r.height;let best=null,dist=64;for(const d of selected){const v=(scales.x(d.x)-x)**2+(scales.y(d.y)-y)**2;if(v<dist){dist=v;best=d}}$('hover').textContent=best?[best.region,best.monkey,best.hemisphere,best.anno,'cluster '+best.cluster].join(' · '):'Hover over the plot to inspect nearby nuclei.'};
async function queryGene(){const token=++pendingGene;$('singleplots').hidden=true;const q=$('geneinput').value.trim();const index=geneNames.findIndex(g=>g.toUpperCase()===q.toUpperCase());if(index<0){$('genestatus').textContent='Gene not found. Select an exact gene symbol.';geneRows=[];return}try{$('genestatus').textContent='Loading '+geneNames[index]+'…';const values=await loadSingle(index);if(token!==pendingGene)return;showSingle(values,geneNames[index]);geneRows=summarizeSingle(values).filter(match).sort((a,b)=>b.mean-a.mean);$('genestatus').textContent=geneNames[index]+' · '+fmt(geneRows.length)+' matching groups';table('genetable',geneRows,['region','monkey','hemisphere','anno','n','mean','pct']);const top=geneRows.slice(0,20),max=Math.max(.001,...top.map(r=>r.mean));$('genechart').innerHTML=top.map(r=>'<div class="barrow" style="grid-template-columns:185px 1fr 85px"><span>'+esc([r.region,r.monkey,r.hemisphere,r.anno].join(' · '))+'</span><div class="track"><div class="'+(r.hemisphere==='LP'?'lp':'rp')+'" style="width:'+100*r.mean/max+'%"></div></div><span>'+r.mean.toFixed(3)+'</span></div>').join('');}catch(e){if(token===pendingGene)$('genestatus').textContent=e.message}}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{active=b.dataset.view;document.querySelectorAll('.view').forEach(s=>s.classList.toggle('hidden',s.id!==active));document.querySelectorAll('nav button').forEach(s=>s.classList.toggle('active',s===b));$('filters').classList.toggle('hidden',['methods','results'].includes(active));if(active==='cells'){draw();cellPage()}if(active==='gene'&&$('geneinput').value)queryGene()});
for(const k of filters)$(k).onchange=update;$('reset').onclick=()=>{for(const k of filters)$(k).value=k==='group'?'Projection':'';update()};$('colorby').onchange=draw;$('prev').onclick=()=>{if(page>0){page--;cellPage()}};$('next').onclick=()=>{if((page+1)*30<selected.length){page++;cellPage()}};$('geneform').onsubmit=e=>{e.preventDefault();queryGene()};$('downloadCounts').onclick=()=>csv('sample_coverage.csv',counts);$('downloadCells').onclick=()=>csv('cell_annotations_umap.csv',selected);$('downloadGene').onclick=()=>csv($('geneinput').value+'_expression.csv',geneRows);
$('geneinput').oninput=()=>{const q=$('geneinput').value.toUpperCase();$('genelist').innerHTML=(q?geneNames.filter(g=>g.toUpperCase().startsWith(q)).slice(0,80):[]).map(v=>'<option value="'+esc(v)+'">').join('')};
async function init(){
 try{const [m,cols,raw,gn,groups,pairs,reports]=await Promise.all(['manifest.json','columns.json','cells.json','genes.json','gene_groups.json','pairs.json','reports.json'].map(v=>get('data/'+v)));
 manifest=m;$('embeddingmethod').textContent='UMAP coordinates: '+m.umap;$('embeddingtitle').textContent=m.umap.includes('CCA')?'Full CCA UMAP':'Public-reference integrated UMAP';columns=cols;cells=raw.map(r=>Object.fromEntries(cols.map((k,i)=>[k,r[i]])));geneNames=gn;geneGroups=groups;
 const groupMap=new Map(cells.map(r=>[[r.region,r.monkey,r.hemisphere].join('|'),r.group]));for(const r of geneGroups)r.group=groupMap.get([r.region,r.monkey,r.hemisphere].join('|'));
 for(const k of filters)options(k,[...new Set(cells.map(r=>r[k]))].sort(),k==='group'?'Projection':'');
 $('total').textContent=fmt(m.n);$('regions').textContent=fmt(m.region_count);$('genes').textContent=fmt(m.genes);
 $('reportcards').innerHTML=reports.map(r=>'<div class="report"><img src="'+esc(r.image)+'" alt="'+esc(r.title)+'"><a href="'+esc(r.pdf)+'" target="_blank">'+esc(r.title)+' · PDF</a></div>').join('');
 table('pairtable',pairs,['region','Monkey','label','LP_n','RP_n','LP_V1_pct','RP_V4_pct','delta_pp']);update();
 }catch(e){$('error').textContent='Loading failed: '+e.message}
}
init();

let libraryPromise, singleCache, featureState;
async function loadSingle(index){
 const shardIndex=Math.floor(index/64);
 libraryPromise ||= get('data/libraries.json');
 if(singleCache?.index!==shardIndex){
  const promise=(async()=>{const response=await fetch('data/single/'+shardIndex+'.bin.gz');if(!response.ok)throw Error('Unable to load single-nucleus counts');return new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())})();
  singleCache={index:shardIndex,promise};
 }
 const [libraries,bytes]=await Promise.all([libraryPromise,singleCache.promise]);
 const header=new DataView(bytes.buffer), n=header.getUint32(0,true),start=4+4*n;
 const values=new Float32Array(cells.length);
 let p=start+header.getUint32(4+4*(index%64),true),end=start+header.getUint32(8+4*(index%64),true),cell=0;
 function read(){let v=0,shift=0,b;do{if(p>=end)throw Error('Invalid single-nucleus data');b=bytes[p++];v|=(b&127)<<shift;shift+=7;}while(b&128);return v>>>0}
 while(p<end){cell+=read();const count=read();if(cell>=cells.length)throw Error('Invalid nucleus index');values[cell]=Math.log1p(10000*count/libraries[cell]);}
 return values;
}
function expressionColor(t){const x=Math.min(1,Math.max(0,t));const a=[235,230,248],b=[81,35,142];return 'rgb('+a.map((v,i)=>Math.round(v+(b[i]-v)*x)).join(',')+')'}
function showSingle(values,gene){
 $('singleplots').hidden=false;
 const indices=[];let max=0,positive=0;
 for(let i=0;i<cells.length;i++)if(match(cells[i])){indices.push(i);max=Math.max(max,values[i]);if(values[i]>0)positive++}
 const c=$('feature'),ctx=c.getContext('2d'),w=c.width,h=c.height;
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 for(const r of cells){x0=Math.min(x0,r.x);x1=Math.max(x1,r.x);y0=Math.min(y0,r.y);y1=Math.max(y1,r.y)}
 const s=Math.min((w-70)/(x1-x0),(h-70)/(y1-y0)),x=v=>(w-(x1-x0)*s)/2+(v-x0)*s,y=v=>(h+(y1-y0)*s)/2-(v-y0)*s;
 ctx.clearRect(0,0,w,h);ctx.fillStyle='#e0e4e9';for(const r of cells)ctx.fillRect(x(r.x),y(r.y),1.7,1.7);
 ctx.fillStyle='#b6bcc5';for(const i of indices)if(!values[i])ctx.fillRect(x(cells[i].x),y(cells[i].y),2,2);
 const ordered=indices.filter(i=>values[i]>0).sort((a,b)=>values[a]-values[b]);
 for(const i of ordered){ctx.fillStyle=expressionColor(values[i]/max);ctx.fillRect(x(cells[i].x),y(cells[i].y),2.8,2.8)}
 $('featurelegend').innerHTML='<span>'+esc(gene)+' · log(1 + normalized UMI)</span><div class="expression-gradient"></div><span>0 &nbsp; — &nbsp; '+max.toFixed(2)+'</span><p>'+fmt(positive)+' / '+fmt(indices.length)+' selected nuclei detected ('+(100*positive/Math.max(1,indices.length)).toFixed(1)+'%).</p>';
 featureState={values,indices,x,y,gene};
 for(const [id,key] of [['violinregion','region'],['violinmonkey','monkey'],['violinhemisphere','hemisphere']])drawViolin(id,key,indices,values,max);
}
$('feature').onpointermove=e=>{
 if(!featureState)return;const {indices,values,x,y,gene}=featureState,c=$('feature'),r=c.getBoundingClientRect(),px=(e.clientX-r.left)*c.width/r.width,py=(e.clientY-r.top)*c.height/r.height;
 let nearest=-1,d=49;for(const i of indices){const q=(x(cells[i].x)-px)**2+(y(cells[i].y)-py)**2;if(q<d){nearest=i;d=q}}
 $('featurehover').textContent=nearest<0?'Hover to inspect expression.':[cells[nearest].region,cells[nearest].monkey,cells[nearest].hemisphere,cells[nearest].anno,gene+' = '+values[nearest].toFixed(3)].join(' · ');
};
function drawViolin(id,key,indices,values,max){
 const groups=new Map();for(const i of indices){const label=cells[i][key];if(!groups.has(label))groups.set(label,[]);groups.get(label).push(values[i])}
 const entries=[...groups].sort((a,b)=>a[0].localeCompare(b[0])),canvas=$(id);
 canvas.width=Math.max(680,entries.length*105+100);canvas.height=360;canvas.style.width=key==='region'?canvas.width+'px':'100%';canvas.style.maxWidth=key==='region'?'none':'900px';
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,top=20,bottom=265,left=65,plotMax=Math.max(1,Math.ceil(max)),y=v=>bottom-(bottom-top)*v/plotMax,step=(w-left-20)/Math.max(1,entries.length);
 ctx.font='13px Arial';ctx.fillStyle='#405264';ctx.textAlign='right';for(let t=0;t<=plotMax;t++){ctx.fillStyle='#e1e6eb';ctx.fillRect(left,y(t),w-left-12,1);ctx.fillStyle='#405264';ctx.fillText(t,left-9,y(t)+4)}
 ctx.save();ctx.translate(17,(top+bottom)/2);ctx.rotate(-Math.PI/2);ctx.textAlign='center';ctx.fillText('log(1 + normalized UMI)',0,0);ctx.restore();
 entries.forEach(([name,arr],j)=>{
  const cx=left+step*(j+.5),bins=96,counts=new Float64Array(bins+1),density=new Float64Array(bins+1);
  let detected=0;for(const v of arr){counts[Math.min(bins,Math.round(v/plotMax*bins))]++;if(v>0)detected++}
  const sigma=Math.max(1.4,0.16/plotMax*bins);let peak=0;
  for(let k=0;k<=bins;k++){for(let b=Math.max(0,Math.floor(k-4*sigma));b<=Math.min(bins,Math.ceil(k+4*sigma));b++)density[k]+=counts[b]*Math.exp(-.5*((k-b)/sigma)**2);peak=Math.max(peak,density[k])}
  const half=Math.min(38,step*.4),fill=key==='hemisphere'?color(name):'#7762a9';
  ctx.fillStyle=fill;ctx.globalAlpha=.75;ctx.beginPath();for(let k=0;k<=bins;k++){const xx=cx-half*density[k]/peak,yy=y(k/bins*plotMax);k===0?ctx.moveTo(xx,yy):ctx.lineTo(xx,yy)}for(let k=bins;k>=0;k--)ctx.lineTo(cx+half*density[k]/peak,y(k/bins*plotMax));ctx.closePath();ctx.fill();ctx.globalAlpha=1;
  arr.sort((a,b)=>a-b);const median=arr[Math.floor(arr.length/2)];ctx.strokeStyle='#28394d';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(cx-11,y(median));ctx.lineTo(cx+11,y(median));ctx.stroke();
  ctx.textAlign='center';ctx.fillStyle='#25364a';ctx.font='bold 13px Arial';ctx.fillText(name,cx,bottom+19);ctx.font='12px Arial';ctx.fillText('n = '+fmt(arr.length),cx,bottom+37);ctx.fillText((100*detected/arr.length).toFixed(1)+'% detected',cx,bottom+54);
 });
 if(!entries.length){ctx.textAlign='center';ctx.fillText('No nuclei match the filters',w/2,h/2)}
}

function summarizeSingle(values){
 const key=r=>[r.region,r.monkey,r.hemisphere,r.anno].join('|');
 const groupIndex=new Map(geneGroups.map((r,i)=>[key(r),i]));
 const sums=new Float64Array(geneGroups.length),detected=new Uint32Array(geneGroups.length);
 for(let i=0;i<cells.length;i++){const j=groupIndex.get(key(cells[i]));if(values[i]>0){sums[j]+=Math.expm1(values[i]);detected[j]++}}
 return geneGroups.map((r,i)=>({...r,mean:Math.round(1000*sums[i]/r.n)/1000,pct:Math.round(10000*detected[i]/r.n)/100}));
}
