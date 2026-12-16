const test=require('node:test');const assert=require('node:assert/strict');const J=require('../src/jpeg-codec');
const w=128,h=96,n=w*h/64;
function carrier(seed){let x=seed;const a=new Uint8ClampedArray(w*h*4);for(let p=0;p<a.length;p+=4){x=(Math.imul(x,1664525)+1013904223)>>>0;for(let c=0;c<3;c++)a[p+c]=(x>>>(c*8))&255;a[p+3]=255;}return a;}
const secret=Uint8Array.from({length:n},(_,i)=>i%3===0?1:0),bits=Uint8Array.from({length:n},(_,i)=>i%2);
test('Subtle texture recovers arbitrary message across independent carriers',()=>{const r=J.encode(carrier(1),carrier(2),secret,w,h,{bits});assert.deepEqual(J.decode(r.a,r.b,w,h).bits,secret);});
test('Independent first share reveals no secret with same random bits',()=>{const a=carrier(3),b=carrier(4),x=J.encode(a,b,secret,w,h,{bits}),y=J.encode(a,b,new Uint8Array(n),w,h,{bits});assert.deepEqual(x.a,y.a);});
test('Second share distribution is independent of message via XOR mask',()=>{const a=carrier(5),b=carrier(6),x=J.encode(a,b,secret,w,h,{bits}),y=J.encode(a,b,new Uint8Array(n),w,h,{bits:Uint8Array.from(bits,(v,i)=>v^secret[i])});assert.deepEqual(x.b,y.b);});
test('Saturated pure black and white carriers remain recoverable',()=>{const a=new Uint8ClampedArray(w*h*4),b=new Uint8ClampedArray(w*h*4).fill(255);for(let i=3;i<a.length;i+=4)a[i]=255;const r=J.encode(a,b,secret,w,h,{bits});assert.deepEqual(J.decode(r.a,r.b,w,h).bits,secret);});
test('Rejects wrong dimensions or mask length',()=>{assert.throws(()=>J.encode([],[],[],127,h),/divisible/);assert.throws(()=>J.encode(carrier(1),carrier(2),[],w,h),/mask/);});
test('Subtle image distortion remains low on representative textured RGB carrier',()=>{const a=carrier(22),b=carrier(99),r=J.encode(a,b,secret,w,h,{bits});let sq=0,n=0;for(let i=0;i<a.length;i++)if(i%4!==3){sq+=(a[i]-r.a[i])**2;n++;}const psnr=20*Math.log10(255/Math.sqrt(sq/n));assert.ok(psnr>32,'PSNR: '+psnr);});
