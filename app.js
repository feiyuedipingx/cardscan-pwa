
const $=id=>document.getElementById(id), E=$('edit'), F=$('files'), S=$('status'), cards=[null,null], scanner=new jscanify()
let active=0, reverse=false, drag=-1, busy=false
function canvas(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
function whole(c){return [[0,0],[c.width-1,0],[c.width-1,c.height-1],[0,c.height-1]]}
function detect(c){
 const k=Math.min(1,960/Math.max(c.width,c.height)), t=canvas(Math.round(c.width*k),Math.round(c.height*k))
 t.getContext('2d').drawImage(c,0,0,t.width,t.height)
 let src=cv.imread(t),g=new cv.Mat(),edge=new cv.Mat(),v=new cv.MatVector(),h=new cv.Mat(),q=new cv.Mat(),kernel=cv.Mat.ones(5,5,cv.CV_8U),best=0,res=null
 try{
 cv.cvtColor(src,g,cv.COLOR_RGBA2GRAY);cv.GaussianBlur(g,g,new cv.Size(5,5),0)
 // Blue-red contrast separates pale blue cards from warm wood even at equal luminance.
 for(let pass=0;pass<3;pass++){
 if(pass===2){
 let pixels=src.data,mask=edge.data
 for(let j=0;j<mask.length;j++)mask[j]=Math.max(0,Math.min(255,128+pixels[4*j+2]-pixels[4*j]))
 cv.GaussianBlur(edge,edge,new cv.Size(7,7),0)
 cv.threshold(edge,edge,0,255,cv.THRESH_BINARY|cv.THRESH_OTSU)
 }else
 if(pass)cv.threshold(g,edge,0,255,cv.THRESH_BINARY|cv.THRESH_OTSU);else cv.Canny(g,edge,25,85)
 cv.morphologyEx(edge,edge,cv.MORPH_CLOSE,kernel)
 cv.findContours(edge,v,h,cv.RETR_LIST,cv.CHAIN_APPROX_SIMPLE)
 for(let i=0;i<v.size();i++){
 let m=v.get(i)
 try{
 let area=cv.contourArea(m)/t.width/t.height
 if(area<.07||area>.98)continue
 cv.approxPolyDP(m,q,cv.arcLength(m,true)*.022,true)
 if(q.rows!==4||!cv.isContourConvex(q))continue
 let p=Array.from({length:4},(_,j)=>[q.data32S[2*j]/k,q.data32S[2*j+1]/k])
 let cx=p.reduce((s,a)=>s+a[0],0)/4,cy=p.reduce((s,a)=>s+a[1],0)/4
 p.sort((a,b)=>Math.atan2(a[1]-cy,a[0]-cx)-Math.atan2(b[1]-cy,b[0]-cx))
 let d=p.map(([x,y],j)=>Math.hypot(x-p[(j+1)%4][0],y-p[(j+1)%4][1]))
 let ratio=(d[0]+d[2])/(d[1]+d[3])
 if(ratio<1){p.push(p.shift());ratio=1/ratio}
 if(p[0][0]>p[1][0])p.push(...p.splice(0,2))
 let score=area*Math.exp(-3*Math.abs(Math.log(ratio/1.585)))
 if(d.filter(len=>len<20).length||p.filter(([x,y])=>x<3||y<3||x>c.width-4||y>c.height-4).length>=3)continue
 if(score>best&&ratio<2.18&&ratio>1.18){best=score;res=p}
 }finally{m.delete()}
 }}
 }finally{for(let m of [src,g,edge,v,h,q,kernel])m.delete()}
 return res
}
function scan(c){
 let p=detect(c)
 if(p)return {c,p,note:'已自动找边，请核对四角和文字方向。'}
 let w=Math.min(c.width*.88,c.height*1.585*.88),h=w/1.585,x=(c.width-w)/2,y=(c.height-h)/2
 return {c,p:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],pending:true,manual:true,note:'未识别到卡片，请拖动四角后确认选区。已裁好的照片可选「使用整图」。'}
}
function aspect(p){
 let d=p.map(([x,y],i)=>Math.hypot(x-p[(i+1)%4][0],y-p[(i+1)%4][1]))
 return (d[0]+d[2])/(d[1]+d[3])
}
function render(o){
 if(o.pending){o.out=null;return}
 const [topLeftCorner,topRightCorner,bottomRightCorner,bottomLeftCorner]=o.p.map(([x,y])=>({x,y}))
 o.out=scanner.extractPaper(o.c,1011,638,{topLeftCorner,topRightCorner,bottomRightCorner,bottomLeftCorner})
}
function paint(){
 let o=cards[active];E.hidden=!o;$('empty').hidden=!!o;if(!o)return
 let {c,p}=o;E.width=c.width;E.height=c.height;let ctx=E.getContext('2d'),r=E.width/E.getBoundingClientRect().width
 ctx.drawImage(c,0,0);ctx.beginPath();ctx.rect(0,0,E.width,E.height);ctx.moveTo(...p[0]);p.slice(1).forEach(a=>ctx.lineTo(...a));ctx.closePath();ctx.fillStyle='#00191d88';ctx.fill('evenodd');ctx.strokeStyle='#19e1bf';ctx.lineWidth=2*r;ctx.stroke()
 for(let a of p){ctx.beginPath();ctx.arc(...a,7*r,0,7);ctx.fillStyle='white';ctx.fill();ctx.stroke()}
}
function show(i){
 $('tools').hidden=!cards[i]
 document.querySelector('label[for=camera]').textContent='拍摄'+(i?'人像面':'国徽面')
 $('next').hidden=!cards[i]?.out||!!cards[1-i]
 $('next').textContent='下一步 · '+(i?'国徽面':'人像面')+' →'
 active=i;drag=-1;['a','b'].forEach((id,j)=>{$(id).className=i===j?'on':'';$(id).textContent=['01　国徽面','02　人像面'][j]+(cards[j]?.pending?' · 待确认':cards[j]?' ✓':'')})
 for(let id of ['rotate','detect','full'])$(id).disabled=!cards[i]
 $('confirmCrop').hidden=!cards[i]?.pending
 S.style.color=cards[i]?.pending?'#a74211':''
 S.textContent=cards[i]?.note||'请选择该面的照片。';paint();preview()
}
function compose(c,a4){
 let gap=Math.round(300*Number($('gap').value)/25.4)
 c.width=a4?2480:1059;c.height=a4?3508:1324+gap
 let ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)
 for(let j=0;j<2;j++){
 let o=cards[reverse?1-j:j];ctx.save();ctx.translate(Math.floor((c.width-1011)/2),(a4?355:24)+j*(638+gap))
 ctx.beginPath();ctx.roundRect(0,0,1011,638,34);ctx.clip()
 if(o?.pending){
 let scale=Math.min(1011/o.c.width,638/o.c.height),w=o.c.width*scale,h=o.c.height*scale
 ctx.fillStyle='#edf1f1';ctx.fillRect(0,0,1011,638);ctx.drawImage(o.c,(1011-w)/2,(638-h)/2,w,h)
 ctx.fillStyle='#183234da';ctx.fillRect(0,502,1011,136);ctx.fillStyle='white';ctx.font='46px sans-serif';ctx.textAlign='center';ctx.fillText('待确认选区 · 当前显示原图',505,586)
 }else if(o){ctx.drawImage(o.out,0,0);if($('mark').value.trim()){ctx.translate(505,319);ctx.rotate(-.38);ctx.font='bold 52px sans-serif';ctx.textAlign='center';ctx.fillStyle='rgba(153,28,27,.34)';for(let y of [-180,10,200])ctx.fillText($('mark').value,0,y,810)}}
 else{ctx.fillStyle='#e8eeec';ctx.fillRect(0,0,1011,638);ctx.fillStyle='#738a85';ctx.font='48px sans-serif';ctx.textAlign='center';ctx.fillText((reverse?1-j:j)?'人像面':'国徽面',505,330)}
 ctx.restore()}
}
function preview(){compose($('preview'),$('mode').selectedIndex);$('save').disabled=$('print').disabled=!cards.every(o=>o?.out)||busy}
async function loadFiles(files){
 if(!files.length||busy||F.disabled)return
 busy=true;let i=files.length>1?0:active;preview();S.textContent='正在处理…'
 try{let temp=[]
 for(let f of [...files].slice(0,2)){
 let img;try{img=await createImageBitmap(f)}catch(error){if(!await HeicTo.isHeic(f)&&!/[.]hei[cf]$/i.test(f.name))throw error;S.textContent='正在本机解码 HEIC 照片…';img=await HeicTo({blob:f,type:'bitmap',options:{}})}let k=Math.min(1,2400/Math.max(img.width,img.height)),c=canvas(Math.round(img.width*k),Math.round(img.height*k))
 c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close()
 let o=scan(c);render(o);temp.push(o)}
 temp.forEach((o,j)=>cards[i+j]=o);show(cards.some(o=>o?.pending)?cards.findIndex(o=>o?.pending):i)
 }catch(err){console.error(err);S.textContent='无法读取照片，请确认原图已下载，或在手机上导出为 JPEG 后重试。'}finally{busy=false;preview()}
}
F.onchange=()=>{loadFiles([...F.files]);F.value=''}
window.ondragover=e=>e.preventDefault();window.ondrop=e=>{e.preventDefault();loadFiles(e.dataTransfer.files)}
function point(e){let r=E.getBoundingClientRect();return [Math.max(0,Math.min(E.width-1,(e.clientX-r.left)*E.width/r.width)),Math.max(0,Math.min(E.height-1,(e.clientY-r.top)*E.height/r.height))]}
E.onpointerdown=e=>{let [x,y]=point(e);let ds=cards[active].p.map(([u,v])=>Math.hypot(x-u,y-v));drag=ds.indexOf(Math.min(...ds));E.setPointerCapture(e.pointerId)}
E.onpointermove=e=>{if(drag<0)return;let o=cards[active],p=o.p.slice();p[drag]=point(e)
 if(p.every(([x,y],i)=>{let [a,b]=p[(i+1)%4],[c,d]=p[(i+2)%4];return (a-x)*(d-y)-(b-y)*(c-x)>10})){o.p=p;paint()}}
function update(){let o=cards[active];render(o);show(active)}
E.onlostpointercapture=()=>{if(drag>=0){drag=-1;let o=cards[active];o.pending=o.pending||aspect(o.p)<1.16||aspect(o.p)>2.2;o.note=o.pending?'请核对四角，点击「确认选区」生成预览。':'已手动调整，请核对预览。';update()}}
$('detect').onclick=()=>{cards[active]=scan(cards[active].c);update()}
$('confirmCrop').onclick=()=>{let o=cards[active];if(aspect(o.p)<1.08||aspect(o.p)>2.5){S.textContent='选区比例异常，请将证件横向放置，调整四角后再确认。';return}o.manual=false;o.pending=false;o.note='已确认选区，请核对预览。';update();if(cards[1-active]?.pending)show(1-active)}
$('full').onclick=()=>{let o=cards[active];o.p=whole(o.c);o.manual=false;o.pending=Math.abs(aspect(o.p)/1.585-1)>.06;o.note=o.pending?'整图与卡片比例不符，请旋转或调整四角。':'已使用整图。';update()}
$('rotate').onclick=()=>{let o=cards[active],c=o.c,t=canvas(c.height,c.width),x=t.getContext('2d');x.translate(c.height,0);x.rotate(Math.PI/2);x.drawImage(c,0,0);o.c=t;o.p=o.p.map(([a,b])=>[c.height-1-b,a]);o.p.unshift(o.p.pop());o.pending=o.manual||aspect(o.p)<1.12||aspect(o.p)>2.25;o.note=o.manual?'请调整四角后确认选区。':o.pending?'请再旋转 90° 让卡片横放，或调整四角。':'请核对文字方向。';update()}
$('swap').onclick=()=>{reverse=!reverse;preview()}
for(let id of ['mode','gap','mark'])$(id).oninput=preview
$('print').onclick=()=>{compose($('printout'),true);window.print()}
$('save').onclick=async()=>{
 let jpg=$('format').selectedIndex,blob=await new Promise(done=>$('preview').toBlob(done,jpg?'image/jpeg':'image/png',.97)),u=new Uint8Array(await blob.arrayBuffer())
 if(jpg){if(u[6]===74&&u[7]===70)u.set([1,1,44,1,44],13)}
 else{
 let chunk=new Uint8Array([0,0,0,9,112,72,89,115,0,0,46,35,0,0,46,35,1,0,0,0,0]),crc=-1
 for(let b of chunk.slice(4,17)){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 new DataView(chunk.buffer).setUint32(17,~crc)
 let pos=33;while(pos<u.length){let len=new DataView(u.buffer).getUint32(pos),type=String.fromCharCode(...u.slice(pos+4,pos+8));if(type==='IDAT')break;if(type==='pHYs'){u=new Uint8Array(await new Blob([u.slice(0,pos),u.slice(pos+12+len)]).arrayBuffer());break}pos+=len+12}
 u=new Blob([u.slice(0,33),chunk,u.slice(33)])
 }
 const file=new File([u],'证件合成'+($('mode').selectedIndex?'_A4':'')+(jpg?'.jpg':'.png'),{type:blob.type})
 if(navigator.canShare?.({files:[file]})){
 try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}
 }
 let url=URL.createObjectURL(file),a=$('download');a.href=url;a.download=file.name
 if(navigator.maxTouchPoints){$('exported').src=url;$('result').showModal()}else{a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
}
show(0)
$('next').onclick=()=>show(1-active)
$('camera').onchange=e=>{loadFiles([...e.target.files]);e.target.value=''}
$('reset').onclick=()=>{if(!cards.some(Boolean)||confirm('清空当前照片和水印？')){cards.fill(null);reverse=false;$('mark').value='';E.width=1;$('printout').width=1;show(0)}}
$('close').onclick=()=>$('result').close()
$('result').onclose=()=>{URL.revokeObjectURL($('exported').src);$('exported').removeAttribute('src');$('download').removeAttribute('href')}
function ready(){$('camera').disabled=false;F.disabled=false;$('engine').textContent='●  本地运行 · 照片不上传'}
if(cv.Mat)ready();else if(cv.then)cv.then(m=>{window.cv=m;ready()});else cv.onRuntimeInitialized=ready

async function offline(){
 try{
 await navigator.serviceWorker.register('./sw.js')
 const r=await navigator.serviceWorker.ready
 let channel=new MessageChannel()
 channel.port1.onmessage=e=>{$('offline').textContent=e.data?'离线就绪':'缓存不完整，请联网重开'}
 r.active.postMessage('check',[channel.port2])
 }catch(e){$('offline').textContent='仅在线可用，请联网重试'}
}
offline()
setTimeout(()=>{if($('offline').textContent.includes('正在'))$('offline').textContent='尚未离线就绪，请联网重开'},45000)
