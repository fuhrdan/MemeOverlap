/* MemeOverlap — dependency-free visual secret sharing codec. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.MemeCodec=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const PATTERNS=Object.freeze([3,5,6,9,10,12]);
  function dimensions(w,h){
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>1600000) throw Error('Invalid or oversized image dimensions.');
  }
  function expectRGBA(x,n){if(!x||x.length!==n*4)throw Error('Unexpected RGBA buffer length.');}
  function randomPatterns(n,cryptoSource=globalThis.crypto){
    if(!cryptoSource||typeof cryptoSource.getRandomValues!=='function')throw Error('Secure randomness is not available in this browser.');
    const result=new Uint8Array(n), block=new Uint8Array(16384);
    let i=0;
    while(i<n){cryptoSource.getRandomValues(block);for(const b of block){if(b<252){result[i++]=PATTERNS[b%6];if(i===n)break;}}}
    return result;
  }
  // Each 2x2 pixel cell contains exactly two dark and two bright subpixels.
  // The choice of mask for share A is random; B uses that mask or its complement.
  // Carrier imagery controls the shades, never the selection of subpixels.
  function encode(a,b,secret,w,h,options={}){
    dimensions(w,h);const n=w*h;expectRGBA(a,n);expectRGBA(b,n);
    if(!secret||secret.length!==n)throw Error('Unexpected secret mask length.');
    const masks=options.masks||randomPatterns(n,options.cryptoSource);
    if(masks.length!==n)throw Error('Unexpected random mask length.');
    const outA=new Uint8ClampedArray(n*16),outB=new Uint8ClampedArray(n*16),ow=w*2;
    const mode=options.style==='mono'?'mono':options.style==='bold'?'bold':'color';
    function shade(src,i,dark,c){
      if(mode==='mono')return dark?0:255;
      const channel=src[i*4+c],alpha=src[i*4+3]/255;
      const v=channel*alpha+255*(1-alpha);
      return mode==='bold'?(dark?Math.round(v*.35):Math.round(138+v*.459)):(dark?Math.round(v*.24):Math.round(166+v*.349));
    }
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x,m=masks[i];
      if(!PATTERNS.includes(m))throw Error('Invalid random pattern.');
      const other=secret[i]?15^m:m;
      for(let k=0;k<4;k++){
        const j=((y*2+(k>>1))*ow+x*2+(k&1))*4;
        for(let c=0;c<3;c++){outA[j+c]=shade(a,i,Boolean(m&(1<<k)),c);outB[j+c]=shade(b,i,Boolean(other&(1<<k)),c);}
        outA[j+3]=outB[j+3]=255;
      }
    }
    return {a:outA,b:outB,width:w*2,height:h*2};
  }
  function multiply(a,b,w,h){
    const n=w*h;expectRGBA(a,n);expectRGBA(b,n);
    const out=new Uint8ClampedArray(n*4);
    for(let p=0;p<out.length;p+=4){
      for(let c=0;c<3;c++){
        const av=255-(255-a[p+c])*a[p+3]/255,bv=255-(255-b[p+c])*b[p+3]/255;
        out[p+c]=Math.round(av*bv/255);
      }
      out[p+3]=255;
    }
    return out;
  }
  function darkMask(src,x,y,w){
    const values=[];
    for(let k=0;k<4;k++){
      const p=((y*2+(k>>1))*w+x*2+(k&1))*4;
      const l=(.2126*src[p]+.7152*src[p+1]+.0722*src[p+2])*(src[p+3]/255)+255*(1-src[p+3]/255);
      values.push({k,l});
    }
    values.sort((a,b)=>a.l-b.l);
    // Both dark and bright regions must have a meaningful luminance gap.
    return values[2].l-values[1].l>=22?(1<<values[0].k)|(1<<values[1].k):0;
  }
  function decode(a,b,w,h){
    if(w%2||h%2)throw Error('Shares must have even pixel dimensions.');
    dimensions(w/2,h/2);expectRGBA(a,w*h);expectRGBA(b,w*h);
    const dw=w/2,dh=h/2,n=dw*dh,out=new Uint8ClampedArray(n*4),bits=new Uint8Array(n);
    let matched=0,invalid=0;
    for(let y=0;y<dh;y++)for(let x=0;x<dw;x++){
      const i=y*dw+x,ma=darkMask(a,x,y,w),mb=darkMask(b,x,y,w);
      let v=128;
      if(ma&&mb&&ma===mb){v=255;matched++;}
      else if(ma&&mb&&(ma^mb)===15){v=0;matched++;bits[i]=1;}
      else invalid++;
      const p=i*4;out[p]=out[p+1]=out[p+2]=v;out[p+3]=255;
    }
    return {rgba:out,bits,width:dw,height:dh,matchRatio:matched/n,invalid};
  }
  return Object.freeze({PATTERNS,randomPatterns,encode,multiply,decode});
});
