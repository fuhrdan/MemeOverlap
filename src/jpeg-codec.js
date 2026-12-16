/* Compression-texture (QIM) visual sharing. No JPEG metadata required. */
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.JpegCodec=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const B=8,STEP=3.0;
 const BASIS=[[2,1],[1,2],[2,2]].map(([u,v])=>Float64Array.from({length:64},(_,k)=>2*Math.cos(Math.PI*(k%8+.5)*u/8)*Math.cos(Math.PI*(Math.floor(k/8)+.5)*v/8)));
 const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
 const parity=n=>((n%2)+2)%2;
 function dims(w,h){
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<B||h<B||w%B||h%B||w*h>6400000)throw Error('JPEG shares must have matching dimensions divisible by 8.');
  return {cols:w/B,rows:h/B,n:w*h/64};
 }
 function input(a,w,h){if(!a||a.length!==w*h*4)throw Error('Invalid image data.');}
 function bitSource(n,cryptoSource=globalThis.crypto){
  if(!cryptoSource?.getRandomValues)throw Error('Secure randomness unavailable.');
  const a=new Uint8Array(n);
  for(let i=0;i<n;i+=65536)cryptoSource.getRandomValues(a.subarray(i,Math.min(n,i+65536)));
  for(let i=0;i<n;i++)a[i]&=1;return a;
 }
 function luma(a,p){return .299*a[p]+.587*a[p+1]+.114*a[p+2];}
 function index(k,bx,by,w){return ((by*B+(k>>3))*w+bx*B+(k&7))*4;}
 function coeff(a,bx,by,w,basis){
  let c=0;for(let k=0;k<64;k++)c+=luma(a,index(k,bx,by,w))*basis[k];return c/64;
 }
 function cell(a,bx,by,w,bit){
  // Reserve a small amount of headroom near extreme black/white.
  // Quantize selected mid-low frequency coefficients to one of two parity lattices.
  const desired=BASIS.map(b=>{const c=coeff(a,bx,by,w,b);return (2*Math.round((c/STEP-bit)/2)+bit)*STEP;});
  for(let pass=0;pass<4;pass++){
   const deltas=BASIS.map((b,i)=>desired[i]-coeff(a,bx,by,w,b));
   for(let k=0;k<64;k++){
    const delta=deltas.reduce((s,d,i)=>s+d*BASIS[i][k],0),p=index(k,bx,by,w);
    for(let ch=0;ch<3;ch++)a[p+ch]=clamp(a[p+ch]+delta,0,255);
   }
  }
 }
 function prepare(a,w,h){input(a,w,h);const out=new Uint8ClampedArray(a.length);
  for(let p=0;p<a.length;p+=4){const alpha=a[p+3]/255;for(let c=0;c<3;c++)out[p+c]=clamp(a[p+c]*alpha+255*(1-alpha),3,252);out[p+3]=255;}return out;
 }
 function encode(a,b,mask,w,h,options={}){
  const {cols,rows,n}=dims(w,h);input(a,w,h);input(b,w,h);
  if(!mask||mask.length!==n)throw Error('Invalid JPEG secret mask dimensions.');
  const random=options.bits||bitSource(n,options.cryptoSource);
  if(random.length!==n)throw Error('Invalid bit mask.');
  const outA=prepare(a,w,h),outB=prepare(b,w,h);
  for(let by=0;by<rows;by++)for(let bx=0;bx<cols;bx++){
   const i=by*cols+bx,bit=random[i]&1;cell(outA,bx,by,w,bit);cell(outB,bx,by,w,bit^(mask[i]?1:0));
  }
  return {a:outA,b:outB,width:w,height:h};
 }
 function read(a,bx,by,w){
  let vote=0;
  for(const basis of BASIS){const v=coeff(a,bx,by,w,basis)/STEP,n=Math.round(v),certainty=1-2*Math.abs(v-n);vote+=(parity(n)?-1:1)*certainty;}
  return {bit:vote<0?1:0,confidence:Math.abs(vote)/BASIS.length};
 }
 function decode(a,b,w,h){
  const {cols,rows,n}=dims(w,h);input(a,w,h);input(b,w,h);
  const rgba=new Uint8ClampedArray(n*4),bits=new Uint8Array(n);let certainty=0;
  for(let by=0;by<rows;by++)for(let bx=0;bx<cols;bx++){
   const i=by*cols+bx,p=i*4,one=read(a,bx,by,w),two=read(b,bx,by,w);bits[i]=one.bit^two.bit;
   certainty+=Math.min(one.confidence,two.confidence);
   rgba[p]=rgba[p+1]=rgba[p+2]=bits[i]?0:255;rgba[p+3]=255;
  }
  return {rgba,bits,width:cols,height:rows,confidence:certainty/n};
 }
 function extract(a,w,h){
 const {cols,rows,n}=dims(w,h);input(a,w,h);const bits=new Uint8Array(n);let confidence=0;
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const r=read(a,x,y,w);bits[y*cols+x]=r.bit;confidence+=r.confidence;}
 return {bits,width:cols,height:rows,confidence:confidence/n};
 }
 return Object.freeze({encode,decode,extract,STEP,BLOCK:B});
});
