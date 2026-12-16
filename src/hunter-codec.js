/* MemeOverlap 2.0: pair-addressed, repeated, CRC-checked texture protocol.
 * A 64-bit pair identifier is public metadata within the pixel signal; the
 * actual message frame is split using an independent random one-time mask.
 */
(function(root,factory){const a=factory();if(typeof module==='object'&&module.exports)module.exports=a;else root.HunterCodec=a;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const BLOCK=16,HF=5,PF=3,HEADER_BYTES=19,HEADER_BITS=HEADER_BYTES*8,HEADER_CELLS=HEADER_BITS*HF,MAX_BYTES=140;
const AMP=4.5, BASES=[[3,2],[2,3],[3,3]].map(([u,v])=>Float64Array.from({length:BLOCK*BLOCK},(_,k)=>2*Math.cos(Math.PI*(k%BLOCK+.5)*u/BLOCK)*Math.cos(Math.PI*(Math.floor(k/BLOCK)+.5)*v/BLOCK)));
const MAGIC=[0x4d,0x4f,0x32,0xa5];
const limit=(n,a,b)=>Math.max(a,Math.min(b,n));
function random(n,crypto=globalThis.crypto){if(!crypto?.getRandomValues)throw Error('Secure randomness unavailable.');const x=new Uint8Array(n);for(let i=0;i<n;i+=65536)crypto.getRandomValues(x.subarray(i,Math.min(i+65536,n)));return x;}
function crc32(bytes){let c=0xffffffff;for(const v of bytes){c^=v;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;}
function appendCRC(a){const b=new Uint8Array(a.length+4);b.set(a);new DataView(b.buffer).setUint32(a.length,crc32(a));return b;}
function validCRC(a){return a.length>=4&&new DataView(a.buffer,a.byteOffset,a.byteLength).getUint32(a.length-4)===crc32(a.subarray(0,a.length-4));}
function toBits(a){return Uint8Array.from({length:a.length*8},(_,i)=>(a[i>>3]>>(7-(i&7)))&1);}
function toBytes(a){const b=new Uint8Array(Math.floor(a.length/8));for(let i=0;i<b.length*8;i++)b[i>>3]|=(a[i]&1)<<(7-(i&7));return b;}
function hex(a){return Array.from(a,x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();}
function dims(w,h){if(!Number.isInteger(w)||!Number.isInteger(h)||w%BLOCK||h%BLOCK||w<16||h<16||w*h>6400000)throw Error('Hunter images require dimensions divisible by 16.');const cols=w/BLOCK,rows=h/BLOCK;return {cols,rows,n:cols*rows};}
function capacity(w,h){const {n}=dims(w,h);return Math.max(0,Math.min(MAX_BYTES,Math.floor((n-HEADER_CELLS)/(8*PF))-4));}
function dimensions(width,aspect){const [a,b]=aspect.split(':').map(Number);return [width,Math.round(width*b/a/BLOCK)*BLOCK];}
function permitted(){const x=[];for(const w of [640,960,1280])for(const ar of ['4:3','1:1','16:9','3:4']){const [a,b]=dimensions(w,ar);if(capacity(a,b)>0)x.push({width:a,height:b});}return x;}
function permutation(w,h){const {n}=dims(w,h);const p=Uint32Array.from({length:n},(_,i)=>i);let s=(Math.imul(w,0x9e3779b1)^Math.imul(h,0x85ebca6b)^0x7f4a7c15)>>>0;function next(){s^=s<<13;s^=s>>>17;s^=s<<5;return s>>>0;}for(let i=n-1;i>0;i--){const j=next()%(i+1);[p[i],p[j]]=[p[j],p[i]];}return p;}
function header(id,role,len,w,h){const a=new Uint8Array(15);a.set(MAGIC);a.set(id,4);a[12]=(role&1);a[13]=len;a[14]=((w/BLOCK)^(h/BLOCK))&255;return appendCRC(a);}
function parseHeader(a,w,h){if(a.length!==HEADER_BYTES||!MAGIC.every((v,i)=>a[i]===v)||!validCRC(a)||a[12]>1||a[13]<1||a[13]>capacity(w,h)||a[14]!==(((w/BLOCK)^(h/BLOCK))&255))return null;return {id:hex(a.subarray(4,12)),role:a[12]?'B':'A',length:a[13],width:w,height:h};}
function input(a,w,h){if(!a||a.length!==w*h*4)throw Error('Invalid image data.');}
function luma(a,p){return .299*a[p]+.587*a[p+1]+.114*a[p+2];}
function offsets(cell,w,cols){const base=((Math.floor(cell/cols)*BLOCK)*w+(cell%cols)*BLOCK)*4;return Array.from({length:BLOCK*BLOCK},(_,k)=>base+((k%BLOCK)+Math.floor(k/BLOCK)*w)*4);}
function coeff(a,off,b){let s=0;for(let k=0;k<off.length;k++)s+=luma(a,off[k])*b[k];return s/off.length;}
function embedCell(a,off,bit){const target=bit?AMP:-AMP;for(let pass=0;pass<3;pass++){const d=BASES.map(b=>target-coeff(a,off,b));for(let k=0;k<off.length;k++){let v=d[0]*BASES[0][k]+d[1]*BASES[1][k]+d[2]*BASES[2][k];for(let c=0;c<3;c++)a[off[k]+c]=limit(a[off[k]+c]+v,0,255);}}}
function readCell(a,off){return BASES.reduce((s,b)=>s+limit(coeff(a,off,b)/AMP,-1,1),0)/BASES.length;}
function prepare(a){const out=new Uint8ClampedArray(a.length);for(let p=0;p<a.length;p+=4){const alpha=a[p+3]/255;for(let c=0;c<3;c++)out[p+c]=limit(a[p+c]*alpha+255*(1-alpha),6,249);out[p+3]=255;}return out;}
// Interleave repeated bits across the full carrier rather than neighboring blocks.
function write(a,bits,reps,offset,order,w,cols){for(let r=0;r<reps;r++)for(let i=0;i<bits.length;i++)embedCell(a,offsets(order[offset+r*bits.length+i],w,cols),bits[i]);}
function read(a,n,reps,offset,order,w,cols){const sums=new Float64Array(n);for(let r=0;r<reps;r++)for(let i=0;i<n;i++)sums[i]+=readCell(a,offsets(order[offset+r*n+i],w,cols));let confidence=0;const bits=Uint8Array.from(sums,s=>{confidence+=Math.abs(s)/reps;return s>0?1:0;});return {bits,confidence:confidence/n};}
function encode(a,b,text,w,h,opts={}){
 const {cols}=dims(w,h);input(a,w,h);input(b,w,h);
 const msg=new TextEncoder().encode(text);if(!msg.length||msg.length>capacity(w,h))throw Error('Message must fit within '+capacity(w,h)+' UTF-8 bytes at this image size.');
 const id=opts.id||random(8);if(id.length!==8)throw Error('Invalid pair ID.');
 const frame=appendCRC(msg),mask=opts.mask||random(frame.length);if(mask.length!==frame.length)throw Error('Invalid mask.');
 const other=Uint8Array.from(frame,(v,i)=>v^mask[i]),order=permutation(w,h);
 const x=prepare(a),y=prepare(b);
 write(x,toBits(header(id,0,msg.length,w,h)),HF,0,order,w,cols);write(y,toBits(header(id,1,msg.length,w,h)),HF,0,order,w,cols);
 write(x,toBits(mask),PF,HEADER_CELLS,order,w,cols);write(y,toBits(other),PF,HEADER_CELLS,order,w,cols);
 return {a:x,b:y,width:w,height:h,id:hex(id),length:msg.length};
}
function inspect(a,w,h){const {cols,n}=dims(w,h);input(a,w,h);if(n<HEADER_CELLS)return null;const order=permutation(w,h);
 const meta=read(a,HEADER_BITS,HF,0,order,w,cols),h0=parseHeader(toBytes(meta.bits),w,h);if(!h0)return null;
 const payload=read(a,(h0.length+4)*8,PF,HEADER_CELLS,order,w,cols);
 return {...h0,bytes:toBytes(payload.bits),confidence:Math.min(meta.confidence,payload.confidence)};
}
function combine(a,b){if(!a||!b||a.id!==b.id||a.role===b.role||a.width!==b.width||a.height!==b.height||a.length!==b.length)return {ok:false,reason:'No matching opposite-role pair identifier.'};const frame=Uint8Array.from(a.bytes,(v,i)=>v^b.bytes[i]);if(!validCRC(frame))return {ok:false,reason:'Pair ID matches, but message checksum failed. Try original or higher-quality files.'};try{return {ok:true,id:a.id,message:new TextDecoder('utf-8',{fatal:true}).decode(frame.subarray(0,frame.length-4)),confidence:Math.min(a.confidence,b.confidence)};}catch{return{ok:false,reason:'Invalid message encoding.'};}}
function match(records){const groups=new Map(),results=[];for(const r of records){if(!r.info)continue;const h=r.info,key=h.id+'|'+h.width+'|'+h.height+'|'+h.length;if(!groups.has(key))groups.set(key,{A:[],B:[]});groups.get(key)[h.role].push(r);}for(const item of groups.values())for(const a of item.A)for(const b of item.B){const result=combine(a.info,b.info);results.push({...result,a:a.name,b:b.name,id:a.info.id,confidence:Math.min(a.info.confidence,b.info.confidence)});}return results.sort((a,b)=>Number(b.ok)-Number(a.ok)||b.confidence-a.confidence);}
function candidateSizes(w,h){
 const ratio=w/h;return permitted().filter(c=>Math.abs(c.width/c.height/ratio-1)<.018).sort((a,b)=>Math.abs(Math.log(a.width/w))+Math.abs(Math.log(a.height/h))-Math.abs(Math.log(b.width/w))-Math.abs(Math.log(b.height/h)));
}
function legacyScore(a,b){
 if(!a||!b||a.width!==b.width||a.height!==b.height)return null;
 const {width:w,height:h}=a,n=w*h,bits=new Uint8Array(n);let dark=0,edge=0,borderDark=0,border=0,transitions=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,v=bits[i]=a.bits[i]^b.bits[i];dark+=v;if(x>0){transitions++;edge+=(v!==bits[i-1]);}if(y>0){transitions++;edge+=(v!==bits[i-w]);}if(x<Math.ceil(w*.08)||x>=w-Math.ceil(w*.08)||y<Math.ceil(h*.08)||y>=h-Math.ceil(h*.08)){border++;borderDark+=v;}}
 const density=dark/n;if(density<.01||density>.48)return {score:0,bits,width:w,height:h};
 const coherence=1-edge/Math.max(1,transitions),margin=1-borderDark/Math.max(1,border),densityScore=Math.max(0,1-Math.abs(density-.19)/.33);
 const score=limit((.50*coherence+.3*margin+.2*densityScore)*100,0,100);
 return {score,bits,width:w,height:h};
}
return Object.freeze({BLOCK,capacity,dimensions,permitted,candidateSizes,encode,inspect,combine,match,crc32,legacyScore});
});
