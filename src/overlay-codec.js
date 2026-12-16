/* MemeOverlap direct optical overlay — complementary chroma shares.
 * Source luminance is retained. Normal alpha blending at 50% cancels
 * randomized complementary tint in the background and retains it in the message.
 * No pair IDs, metadata, decoding key or payload extraction required.
 */
(function(root,factory){const a=factory();if(typeof module==='object'&&module.exports)module.exports=a;else root.OverlayCodec=a;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const BLOCK=8,GRAIN=4;
const clamp=(n,a=0,b=255)=>Math.min(b,Math.max(a,n));
function check(w,h){if(!Number.isInteger(w)||!Number.isInteger(h)||w<8||h<8||w%BLOCK||h%BLOCK||w*h>6400000)throw Error('Direct JPG dimensions must be multiples of 8.');return {cols:w/BLOCK,rows:h/BLOCK};}
function input(a,w,h){if(!a||a.length!==w*h*4)throw Error('Invalid image data.');}
function random(n,crypto=globalThis.crypto){if(!crypto?.getRandomValues)throw Error('Secure randomness unavailable.');const a=new Uint8Array(n);for(let i=0;i<n;i+=65536)crypto.getRandomValues(a.subarray(i,Math.min(i+65536,n)));return a;}
function gray(a,i){const alpha=a[i+3]/255;return (.299*a[i]+.587*a[i+1]+.114*a[i+2])*alpha+255*(1-alpha);}
function encode(a,b,mask,w,h,opts={}){
 const {cols,rows}=check(w,h);input(a,w,h);input(b,w,h);
 if(!mask||mask.length!==cols*rows)throw Error('Invalid direct overlay mask.');
 const amp=clamp(Number(opts.strength)||20,6,36),signs=opts.signs||random(w*h/(GRAIN*GRAIN));
 if(signs.length!==w*h/(GRAIN*GRAIN))throw Error('Invalid random tint mask.');
 const x=new Uint8ClampedArray(a.length),y=new Uint8ClampedArray(b.length);
 // Use R/B-opponent tint, zero red-blue average; grayscale carriers avoid interference.
 // 4×4 tint grains inside 8×8 message cells survive JPEG chroma subsampling better than single-pixel dots.
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const k=(j*w+i)*4,q=Math.floor(j/BLOCK)*cols+Math.floor(i/BLOCK);
  const s=(signs[Math.floor(j/GRAIN)*(w/GRAIN)+Math.floor(i/GRAIN)]&1?1:-1)*amp,t=mask[q]?s:-s;
  const ga=clamp(gray(a,k),amp,255-amp),gb=clamp(gray(b,k),amp,255-amp);
  x[k]=ga+s;x[k+1]=ga;x[k+2]=ga-s;x[k+3]=255;
  y[k]=gb+t;y[k+1]=gb;y[k+2]=gb-t;y[k+3]=255;
 }
 return {a:x,b:y,width:w,height:h};
}
function blend(a,b,w,h,options={}){
 input(a,w,h);input(b,w,h);
 const opacity=clamp(Number(options.opacity??.5),0,1),dx=Math.round(options.dx||0),dy=Math.round(options.dy||0),boost=clamp(Number(options.boost??1),1,12),mode=options.mode||'normal',out=new Uint8ClampedArray(a.length);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=(y*w+x)*4,bx=x-dx,by=y-dy;
  let r=a[p],g=a[p+1],z=a[p+2];
  if(bx>=0&&by>=0&&bx<w&&by<h){const q=(by*w+bx)*4;
   if(mode==='multiply'){r=r*(1-opacity)+r*b[q]/255*opacity;g=g*(1-opacity)+g*b[q+1]/255*opacity;z=z*(1-opacity)+z*b[q+2]/255*opacity;}
   else if(mode==='difference'){r=r*(1-opacity)+Math.abs(r-b[q])*opacity;g=g*(1-opacity)+Math.abs(g-b[q+1])*opacity;z=z*(1-opacity)+Math.abs(z-b[q+2])*opacity;}
   else{r=r*(1-opacity)+b[q]*opacity;g=g*(1-opacity)+b[q+1]*opacity;z=z*(1-opacity)+b[q+2]*opacity;}
  }
  const l=(r+g+z)/3;
  out[p]=clamp(l+(r-l)*boost);out[p+1]=clamp(l+(g-l)*boost);out[p+2]=clamp(l+(z-l)*boost);out[p+3]=255;
 }
 return out;
}
// Standard color-channel visualization: absolute red/blue separation of the
// blended image. This is equivalent to isolating chroma after layering; not a payload decoder.
function chroma(rgba,w,h,gain=4){input(rgba,w,h);const out=new Uint8ClampedArray(rgba.length);
 for(let p=0;p<rgba.length;p+=4){const v=255-clamp(Math.abs(rgba[p]-rgba[p+2])*gain);out[p]=out[p+1]=out[p+2]=v;out[p+3]=255;}return out;
}
return Object.freeze({BLOCK,encode,blend,chroma});
});
