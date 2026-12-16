const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../src/codec');
function rgba(w,h,offset=0){const a=new Uint8ClampedArray(w*h*4);for(let i=0;i<a.length;i+=4){a[i]=(i*23+offset)%256;a[i+1]=(i*71+offset)%256;a[i+2]=(i*11+offset)%256;a[i+3]=255;}return a;}
function fixture(){const w=11,h=8,a=rgba(w,h),b=rgba(w,h,127),bits=Uint8Array.from({length:w*h},(_,i)=>i%3===0?1:0),masks=Uint8Array.from({length:w*h},(_,i)=>C.PATTERNS[i%6]);return {w,h,a,b,bits,masks};}
for(const style of ['color','bold','mono']){
  test(style+': exact recovery, independently of carrier colors',()=>{
    const {w,h,a,b,bits,masks}=fixture(),x=C.encode(a,b,bits,w,h,{style,masks});
    assert.equal(x.width,2*w);assert.equal(x.height,2*h);
    const d=C.decode(x.a,x.b,x.width,x.height);
    assert.deepEqual(d.bits,bits);assert.equal(d.matchRatio,1);assert.equal(d.invalid,0);
    for(let i=0;i<bits.length;i++)assert.equal(d.rgba[i*4],bits[i]?0:255);
  });
}
test('all six patterns have two dark subpixels and correct inversion',()=>{
  for(const mask of C.PATTERNS){
    const a=rgba(1,1),b=rgba(1,1,255);
    for(const bit of [0,1]){
      const r=C.encode(a,b,Uint8Array.of(bit),1,1,{style:'mono',masks:Uint8Array.of(mask)});
      assert.equal([...r.a].filter((v,i)=>i%4===0&&v===0).length,2);
      assert.equal([...r.b].filter((v,i)=>i%4===0&&v===0).length,2);
      const o=C.multiply(r.a,r.b,2,2);
      assert.equal([...o].filter((v,i)=>i%4===0&&v===0).length,bit?4:2);
    }
  }
});
test('a single share remains identical for the same mask regardless of secret',()=>{
  const {w,h,a,b,masks}=fixture(),white=new Uint8Array(w*h),black=new Uint8Array(w*h).fill(1);
  assert.deepEqual(C.encode(a,b,white,w,h,{masks}).a,C.encode(a,b,black,w,h,{masks}).a);
  const complemented=Uint8Array.from(masks,m=>15^m);
  assert.deepEqual(C.encode(a,b,white,w,h,{masks}).b,C.encode(a,b,black,w,h,{masks:complemented}).b);
});
test('fresh random patterns are valid and independent',()=>{
  const a=C.randomPatterns(5000),b=C.randomPatterns(5000);assert.equal(a.length,5000);assert.ok(a.every(m=>C.PATTERNS.includes(m)));assert.notDeepEqual(a,b);
});
test('rejects invalid dimensions and masks',()=>{
  assert.throws(()=>C.encode([],[],[],0,0),/dimensions/);
  assert.throws(()=>C.encode(rgba(1,1),rgba(1,1),Uint8Array.of(0),1,1,{masks:Uint8Array.of(0)}),/pattern/);
  assert.throws(()=>C.decode(rgba(3,2),rgba(3,2),3,2),/even/);
});
test('invalid pairing marked gray',()=>{
  const a=rgba(1,1),e=C.encode(a,a,Uint8Array.of(0),1,1,{style:'mono',masks:Uint8Array.of(3)}),
    f=C.encode(a,a,Uint8Array.of(0),1,1,{style:'mono',masks:Uint8Array.of(5)});
  const r=C.decode(e.a,f.b,2,2);
  assert.equal(r.invalid,1);assert.equal(r.rgba[0],128);
});
test('transparent carrier pixels are handled against a white matte',()=>{
  const a=Uint8ClampedArray.of(20,40,60,0),b=Uint8ClampedArray.of(0,0,0,255);
  for(const style of ['bold','color']){
    const e=C.encode(a,b,Uint8Array.of(1),1,1,{style,masks:Uint8Array.of(3)});
    assert.equal(C.decode(e.a,e.b,2,2).bits[0],1);
  }
});
