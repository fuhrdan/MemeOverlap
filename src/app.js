(function(){
  'use strict';
  const $=id=>document.getElementById(id),C=window.MemeCodec,J=window.JpegCodec,H=window.HunterCodec,O=window.OverlayCodec;
  const state={sources:{},imports:{},sourceToken:{a:0,b:0},importToken:{a:0,b:0},encoded:null,decoded:null,mode:'overlap',decodeMode:'overlap',dirty:false};
  const settings=['message','format','resolution','fit','style'];
  function status(id,text,kind=''){const el=$(id);el.textContent=text;el.className='status '+kind;}
  function ctx(c){return c.getContext('2d',{willReadFrequently:true});}
  function clear(c,w=320,h=240,text='No image loaded'){
    c.width=w;c.height=h;const g=ctx(c);g.fillStyle='#121820';g.fillRect(0,0,w,h);g.fillStyle='#728096';g.font='14px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText(text,w/2,h/2);
  }
  function dims(){
    const [a,b]=$('format').value.split(':').map(Number);
    const hunter=$('style').value==='hunter',direct=$('style').value==='direct',jpeg=direct||hunter||$('style').value==='jpeg';
    const w=Number($('resolution').value)*(jpeg?2:1),block=hunter?16:8,h=jpeg?Math.max(block,Math.round(w*b/a/block)*block):Math.round(w*b/a);
    return {w,h,jpeg,hunter,direct};
  }
  function fitted(c,img,w,h,fit){
    c.width=w;c.height=h;c.style.aspectRatio=w+'/'+h;
    const g=ctx(c);g.fillStyle='#e8e9e9';g.fillRect(0,0,w,h);
    const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
    if(!iw||!ih)throw Error('Image is empty.');
    const scale=fit==='contain'?Math.min(w/iw,h/ih):Math.max(w/iw,h/ih);
    const dw=iw*scale,dh=ih*scale;
    g.drawImage(img,(w-dw)/2,(h-dh)/2,dw,dh);
    return g.getImageData(0,0,w,h).data;
  }
  function sourcePixels(k){
    const {w,h}=dims();
    return fitted($('source-'+k),state.sources[k],w,h,$('fit').value);
  }
  function refreshSources(){for(const k of ['a','b'])if(state.sources[k])sourcePixels(k);updateCounter();$('direct-settings').hidden=$('style').value!=='direct';}
  function updateCounter(){const {w,h,hunter}=dims(),text=$('message').value;const bytes=new TextEncoder().encode(text).length;let max=hunter?H.capacity(w,h):140;$('message-count').textContent=hunter?bytes+' UTF-8 bytes':text.length+' characters';$('message-limit').textContent=max+(hunter?' bytes max':' characters max');$('message-count').style.color=hunter&&bytes>max?'#ff9797':'';}
  function setDirty(){
    state.dirty=true;
    status('create-status','Settings changed. Generate a new pair to apply them.');
  }
  async function loadImage(file,maxDimension=12000){
    if(!file)throw Error('No image selected.');
    if(file.size>35*1024*1024)throw Error('Image exceeds the 35 MB file limit.');
    const url=URL.createObjectURL(file);
    try{
      const img=new Image();img.decoding='async';img.src=url;await img.decode();
      if(!img.naturalWidth||!img.naturalHeight)throw Error('Image is empty.');
      if(img.naturalWidth>maxDimension||img.naturalHeight>maxDimension||img.naturalWidth*img.naturalHeight>40000000)throw Error('Image dimensions exceed the supported limit.');
      // Copy into an origin-clean canvas before discarding the object URL.
      const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;ctx(c).drawImage(img,0,0);return c;
    }finally{URL.revokeObjectURL(url);}
  }
  async function uploadSource(k,file){
    if(!file)return;
    const token=++state.sourceToken[k];
    status('create-status','Loading image…');
    try{
      const img=await loadImage(file);if(token!==state.sourceToken[k])return;
      state.sources[k]=img;$('name-'+k).textContent=file.name;sourcePixels(k);setDirty();
    }catch(e){if(token===state.sourceToken[k])status('create-status',e.message||'Could not open this image.','error');}
  }
  function wrapLines(g,text,maxWidth){
    const lines=[];
    for(const paragraph of text.split(/\r?\n/)){
      if(!paragraph.trim()){lines.push('');continue;}
      let line='';
      for(const word of paragraph.trim().split(/\s+/)){
        if(g.measureText(line?line+' '+word:word).width<=maxWidth){line=line?line+' '+word:word;continue;}
        if(line){lines.push(line);line='';}
        if(g.measureText(word).width<=maxWidth){line=word;continue;}
        // Break long unspaced strings by Unicode code point.
        for(const ch of word){
          if(line&&g.measureText(line+ch).width>maxWidth){lines.push(line);line='';}
          line+=ch;
        }
      }
      if(line)lines.push(line);
    }
    return lines;
  }
  function messageMask(text,w,h){
    const c=document.createElement('canvas');c.width=w;c.height=h;const g=ctx(c);
    g.fillStyle='#fff';g.fillRect(0,0,w,h);g.fillStyle='#000';g.textAlign='center';g.textBaseline='middle';
    let size=Math.floor(Math.min(w*.185,h*.25)),lines;
    while(size>=7){g.font='900 '+size+'px Arial, Helvetica, sans-serif';lines=wrapLines(g,text,w*.88);if(lines.length*size*1.20<=h*.84&&((text.trim().split(/\s+/).every(word=>g.measureText(word).width<=w*.88))||size===7))break;size--;}
    if(size<7)throw Error('Message is too large for this format; shorten it or increase output size.');
    const spacing=size*1.20;
    for(let i=0;i<lines.length;i++)g.fillText(lines[i],w/2,h/2+(i-(lines.length-1)/2)*spacing);
    const data=g.getImageData(0,0,w,h).data,mask=new Uint8Array(w*h);
    for(let i=0;i<mask.length;i++)mask[i]=data[i*4]<128?1:0;
    if(!mask.some(Boolean))throw Error('Message did not produce visible text. Try another message.');
    return mask;
  }
  function paint(canvas,rgba,w,h){
    canvas.width=w;canvas.height=h;canvas.style.aspectRatio=w+'/'+h;
    const img=new ImageData(rgba,w,h);ctx(canvas).putImageData(img,0,0);
  }
  function selectMode(prefix,mode){
    for(const m of ['overlap','clean']){
      const btn=$(prefix+'mode-'+m);btn.classList.toggle('selected',m===mode);btn.setAttribute('aria-pressed',m===mode?'true':'false');
    }
  }
  function makeReveal(a,b,w,h,jpeg=false){
    return {overlap:{rgba:C.multiply(a,b,w,h),width:w,height:h},clean:jpeg?J.decode(a,b,w,h):C.decode(a,b,w,h)};
  }
  function textReveal(text){const w=480,h=360,mask=messageMask(text,w,h),rgba=new Uint8ClampedArray(w*h*4);for(let i=0;i<mask.length;i++){rgba[i*4]=rgba[i*4+1]=rgba[i*4+2]=mask[i]?0:255;rgba[i*4+3]=255;}return {rgba,width:w,height:h};}
  function hunterReveal(a,b,w,h,found){return {overlap:{rgba:C.multiply(a,b,w,h),width:w,height:h},clean:textReveal(found.message),found};}
  function restoreCanvas(c,w,h){const t=document.createElement('canvas');t.width=w;t.height=h;const g=ctx(t);g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.drawImage(c,0,0,w,h);return t;}
  function inspectCanvas(c,restore=true){const candidates=H.candidateSizes(c.width,c.height).filter(d=>restore||d.width===c.width&&d.height===c.height);for(const d of candidates){const t=d.width===c.width&&d.height===c.height?c:restoreCanvas(c,d.width,d.height);const info=H.inspect(ctx(t).getImageData(0,0,t.width,t.height).data,t.width,t.height);if(info)return {info,canvas:t,restored:t.width!==c.width||t.height!==c.height};}return null;}
  function directImage(e,mode,options={}){
    const w=e.width,h=e.height;
    if(mode==='clean'){
      const raw=O.blend(e.a,e.b,w,h,{...options,boost:1});
      return {rgba:O.chroma(raw,w,h,Math.max(1,Number(options.boost||5)*2)),width:w,height:h};
    }
    return {rgba:O.blend(e.a,e.b,w,h,options),width:w,height:h};
  }
  function showCreateReveal(){
    if(!state.encoded)return;
    $('create-overlay-settings').hidden=!state.encoded.direct;
    $('mode-overlap').textContent=state.encoded.direct?'Overlap':'Literal blend';
    $('mode-clean').textContent=state.encoded.direct?'Isolate color':'Pattern reveal';
    if(state.encoded.direct){
      const r=directImage(state.encoded,state.mode,{opacity:.5,boost:Number($('create-boost').value)});
      paint($('reveal-canvas'),r.rgba,r.width,r.height);
      $('create-secret-text').hidden=true;$('reveal-hint').textContent=state.mode==='clean'?'Color-channel view of the same blended image. No secret data is decoded.':'Actual normal blend, 50% opacity. Increase saturation to make the colored message stand out.';
      selectMode('',state.mode);return;
    }
    const r=state.encoded.reveal[state.mode];
    paintReveal($('reveal-canvas'),r,state.mode==='clean'&&state.encoded.jpeg&&!state.encoded.hunter);
    $('create-secret-text').hidden=!(state.encoded.hunter&&state.mode==='clean');if(state.encoded.hunter)$('create-secret-text').textContent=state.encoded.reveal.found.message;
    $('reveal-hint').textContent=state.encoded.hunter?(state.mode==='clean'?'Pair ID and message checksum verified.':'Literal image blending does not recover a Hunter message.') : state.encoded.jpeg?(state.mode==='clean'?'Pixel-aligned comparison extracts the paired JPEG texture and reveals the secret.':'Literal Multiply blend of the carrier images; subtle JPEG messages require Pattern reveal.'):(state.mode==='overlap'?'Multiply both image shares at precisely the same size and position.':'Contrast-enhanced recovery from the original two shares.');
    selectMode('',state.mode);
  }
  function paintReveal(canvas,r,upscale){
    if(!upscale){paint(canvas,r.rgba,r.width,r.height);return;}
    const t=document.createElement('canvas');paint(t,r.rgba,r.width,r.height);const factor=Math.max(1,Math.min(8,Math.floor(960/Math.max(r.width,r.height))));canvas.width=r.width*factor;canvas.height=r.height*factor;canvas.style.aspectRatio=r.width+'/'+r.height;const g=ctx(canvas);g.imageSmoothingEnabled=false;g.drawImage(t,0,0,canvas.width,canvas.height);
  }
  function generate(){
    const t=$('message').value.trim();
    if(!t){status('create-status','Enter a secret message first.','error');return;}
    if(!state.sources.a||!state.sources.b){status('create-status','Choose two source images first.','error');return;}
    const button=$('generate');button.disabled=true;status('create-status','Generating two random image shares…');
    requestAnimationFrame(()=>setTimeout(()=>{
      try{
        const {w,h,jpeg,hunter,direct}=dims(),a=sourcePixels('a'),b=sourcePixels('b');
        let enc,reveal;
        if(direct){const secret=messageMask($('message').value,w/8,h/8);enc=O.encode(a,b,secret,w,h,{strength:Number($('texture-strength').value)});reveal=null;}
        else if(hunter){enc=H.encode(a,b,$('message').value,w,h);const found=H.combine(H.inspect(enc.a,w,h),H.inspect(enc.b,w,h));if(!found.ok)throw Error('Generated pair did not pass internal verification.');reveal=hunterReveal(enc.a,enc.b,w,h,found);}
        else{const secret=messageMask($('message').value,jpeg?w/8:w,jpeg?h/8:h);enc=jpeg?J.encode(a,b,secret,w,h):C.encode(a,b,secret,w,h,{style:$('style').value});reveal=makeReveal(enc.a,enc.b,enc.width,enc.height,jpeg);}
        if(!state.encoded||state.encoded.jpeg!==jpeg||state.encoded.hunter!==hunter||state.encoded.direct!==direct)state.mode=direct?'overlap':jpeg?'clean':'overlap';
        state.encoded={...enc,reveal,jpeg,hunter,direct};
        $('pair-id').hidden=!hunter;if(hunter)$('pair-id').textContent='PAIR ID  '+enc.id+'  ·  '+enc.length+' bytes';
        paint($('share-a'),enc.a,enc.width,enc.height);paint($('share-b'),enc.b,enc.width,enc.height);
        const ext=jpeg?'JPG':'PNG';$('output-size').textContent=enc.width+' × '+enc.height+' '+ext;
        $('download-a').textContent='Download A · '+ext;$('download-b').textContent='Download B · '+ext;
        showCreateReveal();
        for(const id of ['download-a','download-b','download-reveal'])$(id).disabled=false;
        state.dirty=false;
        status('create-status','Pair generated. Download both image shares or reveal the overlap below.','success');
      }catch(e){status('create-status',e.message||'Unable to generate shares.','error');}
      finally{button.disabled=false;}
    },0));
  }
  function restoreSamples(){
    for(const k of ['a','b']){
      ++state.sourceToken[k];state.sources[k]=window.MemeSamples.make(k);$('name-'+k).textContent='Original example meme';$('file-'+k).value='';
    }
    refreshSources();generate();
  }
  function save(canvas,name,jpeg=false){
    canvas.toBlob(blob=>{
      if(!blob)return;
      const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1500);
    },jpeg?'image/jpeg':'image/png',jpeg ? 0.95 : undefined);
  }
  function tab(mode){
    $('create-view').hidden=mode!=='create';$('reveal-view').hidden=mode!=='reveal';$('hunter-view').hidden=mode!=='hunter';
    for(const m of ['create','reveal','hunter']){const el=$('tab-'+m);el.classList.toggle('active',m===mode);el.setAttribute('aria-selected',m===mode?'true':'false');}
  }
  async function uploadShare(k,file){
    if(!file)return;
    const token=++state.importToken[k];
    try{
      if(!/\.(png|jpe?g)$/i.test(file.name)&&!['image/png','image/jpeg'].includes(file.type))throw Error('Select an original JPG or PNG share.');
      const c=await loadImage(file,2000);if(token!==state.importToken[k])return;
      if(c.width*c.height>6400000)throw Error('Image exceeds supported dimensions.');
      state.imports[k]=c;state.imports[k+'JPEG']=/\.jpe?g$/i.test(file.name)||file.type==='image/jpeg';$('decode-name-'+k).textContent=file.name;
      if(state.imports.a&&state.imports.b)$('decode-format').value=state.imports.aJPEG||state.imports.bJPEG?'direct':'classic';
      const preview=$('decode-'+k);preview.width=c.width;preview.height=c.height;preview.style.aspectRatio=c.width+'/'+c.height;ctx(preview).drawImage(c,0,0);
      state.decoded=null;$('decode-download').disabled=true;$('decoded-secret-text').hidden=true;clear($('decode-result'),320,240,'Combine both shares');
      $('decode-generate').disabled=!(state.imports.a&&state.imports.b);
      $('overlap-controls').hidden=$('decode-format').value!=='direct';status('decode-status',state.imports.a&&state.imports.b?'Both shares loaded. Ready to overlap.':'Load the other image share.');
    }catch(e){if(token===state.importToken[k])status('decode-status',e.message,'error');}
  }
  function overlayOptions(){return {opacity:Number($('layer-opacity').value)/100,boost:Number($('layer-boost').value),dx:Number($('layer-x').value),dy:Number($('layer-y').value),mode:$('layer-blend').value||'normal'};}
  function syncOverlayLabels(){
    $('opacity-value').textContent=$('layer-opacity').value+'%';$('boost-value').textContent=$('layer-boost').value+'×';$('x-value').textContent=$('layer-x').value+' px';$('y-value').textContent=$('layer-y').value+' px';
  }
  function showDecoded(){
    if(!state.decoded)return;
    $('overlap-controls').hidden=!state.decoded.direct;
    $('decode-mode-overlap').textContent=state.decoded.direct?'Overlap':'Literal blend';
    $('decode-mode-clean').textContent=state.decoded.direct?'Isolate color':'Pattern reveal';
    $('decode-result').classList.toggle('drag-layer',!!state.decoded.direct);
    if(state.decoded.direct){
      const r=directImage(state.decoded,state.decodeMode,overlayOptions());paint($('decode-result'),r.rgba,r.width,r.height);$('decoded-secret-text').hidden=true;selectMode('decode-',state.decodeMode);return;
    }
    const r=state.decoded[state.decodeMode];paintReveal($('decode-result'),r,state.decodeMode==='clean'&&state.decoded.jpeg&&!state.decoded.hunter);$('decoded-secret-text').hidden=!(state.decoded.hunter&&state.decodeMode==='clean');if(state.decoded.hunter)$('decoded-secret-text').textContent=state.decoded.found.message;selectMode('decode-',state.decodeMode);
  }
  function decode(){
    const {a,b}=state.imports;if(!a||!b)return;
    try{
      if($('decode-format').value==='direct'){
        if(a.width!==b.width||a.height!==b.height)throw Error('Direct overlap requires the same image dimensions. Restore the original size before stacking.');
        const w=a.width,h=a.height,ad=ctx(a).getImageData(0,0,w,h).data,bd=ctx(b).getImageData(0,0,w,h).data;
        state.decoded={a:ad,b:bd,width:w,height:h,direct:true,jpeg:true};state.decodeMode='overlap';resetOverlay(false);showDecoded();$('decode-download').disabled=false;
        status('decode-status','Images stacked. If this is a matching pair, the hidden colored message appears at 50% opacity. Isolate color for a clearer view.');return;
      }
      if($('decode-format').value==='hunter'){
        const one=inspectCanvas(a,true),two=inspectCanvas(b,true);if(!one||!two)throw Error('Could not verify both Hunter v2 identifiers. Try the original files or select a legacy codec.');
        const found=H.combine(one.info,two.info);if(!found.ok)throw Error(found.reason);
        const w=one.info.width,h=one.info.height,ad=ctx(one.canvas).getImageData(0,0,w,h).data,bd=ctx(two.canvas).getImageData(0,0,w,h).data;
        state.decoded={...hunterReveal(ad,bd,w,h,found),jpeg:true,hunter:true};state.decodeMode='clean';showDecoded();$('decode-download').disabled=false;
        status('decode-status','Verified pair '+found.id+' · message checksum passed'+(one.restored||two.restored?' · original geometry restored':'')+'.','success');return;
      }
      if(a.width!==b.width||a.height!==b.height)throw Error('Both legacy shares must have exactly the same width and height.');
      const ad=ctx(a).getImageData(0,0,a.width,a.height).data,bd=ctx(b).getImageData(0,0,b.width,b.height).data;
      const jpeg=$('decode-format').value==='jpeg';state.decoded={...makeReveal(ad,bd,a.width,a.height,jpeg),jpeg,hunter:false};state.decodeMode='clean';showDecoded();$('decode-download').disabled=false;
      if(jpeg){const p=state.decoded.clean.confidence*100;status('decode-status','Patterns compared. Texture confidence: '+p.toFixed(0)+'%. This is not a proof that the images are a matching pair.',p>=65?'success':'error');}
      else{const p=state.decoded.clean.matchRatio*100;status('decode-status',p>=98?'Reveal generated. '+p.toFixed(1)+'% of blocks have valid pairing patterns.':'Only '+p.toFixed(1)+'% of blocks pair correctly. Images may be unrelated, altered, or misaligned.',p>=98?'success':'error');}
    }catch(e){status('decode-status',e.message,'error');}
  }
  function resetOverlay(redraw=true){$('layer-opacity').value='50';$('layer-boost').value='5';$('layer-x').value='0';$('layer-y').value='0';$('layer-blend').value='normal';syncOverlayLabels();if(redraw)showDecoded();}
  updateCounter();
  $('texture-strength').addEventListener('input',()=>{$('texture-value').textContent=$('texture-strength').value;setDirty();});
  $('create-boost').addEventListener('input',()=>{$('create-boost-value').textContent=$('create-boost').value+'×';showCreateReveal();});
  for(const id of ['layer-opacity','layer-boost','layer-x','layer-y','layer-blend'])$(id).addEventListener(id==='layer-blend'?'change':'input',()=>{syncOverlayLabels();showDecoded();});
  $('reset-overlap').addEventListener('click',()=>resetOverlay());
  // Direct manipulation moves the upper layer without any secret decoding.
  let dragging=null,queued=false;
  const stage=$('decode-result');
  stage.addEventListener('pointerdown',e=>{if(!state.decoded?.direct)return;const rect=stage.getBoundingClientRect();dragging={x:e.clientX,y:e.clientY,dx:Number($('layer-x').value),dy:Number($('layer-y').value),sx:stage.width/rect.width,sy:stage.height/rect.height};stage.setPointerCapture?.(e.pointerId);});
  stage.addEventListener('pointermove',e=>{if(!dragging)return;const clamp=v=>Math.min(128,Math.max(-128,Math.round(v)));$('layer-x').value=String(clamp(dragging.dx+(e.clientX-dragging.x)*dragging.sx));$('layer-y').value=String(clamp(dragging.dy+(e.clientY-dragging.y)*dragging.sy));syncOverlayLabels();if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;showDecoded();});}});
  for(const e of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(e,()=>{dragging=null;});
  for(const id of settings){
    $(id).addEventListener(id==='message'?'input':'change',()=>{
      if(id==='message')updateCounter();
      if(['format','resolution','fit','style'].includes(id))refreshSources();
      setDirty();
    });
  }
  for(const k of ['a','b']){
    $('file-'+k).addEventListener('change',e=>uploadSource(k,e.target.files[0]));
    $('decode-file-'+k).addEventListener('change',e=>uploadShare(k,e.target.files[0]));
    $('download-'+k).addEventListener('click',()=>{const jpeg=state.encoded?.jpeg;save($('share-'+k),'memeoverlap-share-'+k+(jpeg?'.jpg':'.png'),jpeg);});
    clear($('decode-'+k),320,240,'Load share '+k.toUpperCase());
  }
  for(const m of ['overlap','clean']){
    $('mode-'+m).addEventListener('click',()=>{state.mode=m;showCreateReveal();});
    $('decode-mode-'+m).addEventListener('click',()=>{state.decodeMode=m;showDecoded();});
  }
  $('generate').addEventListener('click',generate);
  $('samples').addEventListener('click',restoreSamples);
  $('download-reveal').addEventListener('click',()=>save($('reveal-canvas'),'memeoverlap-'+state.mode+'.png'));
  $('decode-download').addEventListener('click',()=>save($('decode-result'),'memeoverlap-recovered-'+state.decodeMode+'.png'));
  $('tab-create').addEventListener('click',()=>tab('create'));$('tab-reveal').addEventListener('click',()=>tab('reveal'));$('tab-hunter').addEventListener('click',()=>tab('hunter'));
  $('decode-generate').addEventListener('click',decode);$('decode-format').addEventListener('change',()=>{$('overlap-controls').hidden=$('decode-format').value!=='direct';state.decoded=null;$('decode-download').disabled=true;$('decoded-secret-text').hidden=true;clear($('decode-result'),320,240,'Combine both shares');});

  const hunt={queue:[],records:[],results:[],legacy:[],running:false,cancel:false};
  const pause=()=>new Promise(r=>setTimeout(r,0));
  function node(tag,cls,content){const n=document.createElement(tag);if(cls)n.className=cls;if(content!==undefined)n.textContent=content;return n;}
  function queueUI(){
    $('hunt-queue-info').textContent=hunt.queue.length+' / 100 images selected';
    $('hunt-start').disabled=hunt.running||!hunt.queue.length;
    $('hunt-demo').disabled=hunt.running;$('hunt-clear').disabled=hunt.running;$('hunt-files').disabled=hunt.running;
    $('hunt-cancel').hidden=!hunt.running;
    $('stat-combos').textContent=(hunt.queue.length*(hunt.queue.length-1)/2).toLocaleString();
  }
  function addFiles(files){if(hunt.running)return;const room=100-hunt.queue.length;let n=0;for(const file of Array.from(files).slice(0,room)){hunt.queue.push({name:file.name,file});n++;}
    queueUI();status('hunt-status',n+' images added. Scan when ready.'+(files.length>room?' Limit: 100 images.':''));}
  function updateMetrics(){
    $('stat-scanned').textContent=hunt.records.length;$('stat-tagged').textContent=hunt.records.filter(r=>r.info).length;$('stat-verified').textContent=hunt.results.filter(r=>r.ok).length;
    $('hunt-inventory-count').textContent=hunt.records.length+' scanned';$('hunt-result-count').textContent=hunt.results.length+' matching-ID combinations';
  }
  function inventory(r){
    const tr=node('tr');const values=[r.name,r.width?r.width+' × '+r.height:'—',r.error?'Error: '+r.error:r.info?'Hunter '+r.info.role+(r.restored?' · restored':''):'No v2 identifier',r.info?r.info.id:'—'];
    for(const v of values)tr.appendChild(node('td','',v));$('hunt-inventory').appendChild(tr);
  }
  function showHuntResults(){
    const box=$('hunt-results');box.replaceChildren();
    if(!hunt.results.length){box.appendChild(node('div','empty-hunt','No matching v2 pair found. A single tagged share appears in the inventory; add its counterpart.'));return;}
    for(const r of hunt.results.slice(0,100)){
      const card=node('article','hunt-result'),head=node('div','hunt-result-head');head.appendChild(node('h3','','Pair '+r.id));head.appendChild(node('span',r.ok?'verified-label':'warn-label',r.ok?'✓ CHECKSUM VERIFIED':'CHECKSUM FAILED'));card.appendChild(head);
      const thumbs=node('div','hunt-thumbs');
      for(const k of ['a','b']){const rec=hunt.records.find(x=>x.name===r[k]);if(rec?.thumb){const im=node('img');im.src=rec.thumb;im.alt=r[k];thumbs.appendChild(im);}}
      card.appendChild(thumbs);card.appendChild(node('small','',r.a+' + '+r.b+' · texture confidence '+Math.round(r.confidence*100)+'%'));
      card.appendChild(node('div',r.ok?'secret-text':'warn-label',r.ok?r.message:r.reason));box.appendChild(card);
    }
  }
  function showLegacy(){
    $('legacy-panel').hidden=!$('hunt-legacy').checked;
    $('legacy-count').textContent=hunt.legacy.length+' ranked · unverified';
    const out=$('legacy-results');out.replaceChildren();
    if(!hunt.legacy.length){out.appendChild(node('div','empty-hunt','No same-sized legacy candidates scored above the minimum.'));return;}
    for(const r of hunt.legacy){const card=node('div','legacy-card'),c=node('canvas');const rgba=new Uint8ClampedArray(r.bits.length*4);for(let i=0;i<r.bits.length;i++){rgba[i*4]=rgba[i*4+1]=rgba[i*4+2]=r.bits[i]?0:255;rgba[i*4+3]=255;}paint(c,rgba,r.width,r.height);card.appendChild(c);const info=node('div');info.appendChild(node('strong','',r.a+' + '+r.b));info.appendChild(node('small','',Math.round(r.score)+' / 100 visual structure · NOT VERIFIED'));card.appendChild(info);out.appendChild(card);}
  }
  async function scan(){
    if(hunt.running||!hunt.queue.length)return;hunt.running=true;hunt.cancel=false;hunt.records=[];hunt.results=[];hunt.legacy=[];queueUI();$('hunt-report').disabled=true;
    $('hunt-inventory').replaceChildren();$('hunt-results').replaceChildren(node('div','empty-hunt','Inspecting the image collection…'));$('hunt-progress').max=hunt.queue.length;$('hunt-progress').value=0;updateMetrics();$('legacy-panel').hidden=true;
    const legacy=$('hunt-legacy').checked,restore=$('hunt-resize').checked;
    try{
      for(const entry of hunt.queue){
        if(hunt.cancel)break;
        status('hunt-status','Inspecting '+(hunt.records.length+1)+' of '+hunt.queue.length+': '+entry.name);
        await pause();let r={name:entry.name};
        try{
          const c=entry.canvas||await loadImage(entry.file,5000);r.width=c.width;r.height=c.height;
          const thumb=restoreCanvas(c,144,Math.max(1,Math.min(144,Math.round(144*c.height/c.width))));r.thumb=thumb.toDataURL('image/jpeg',.7);
          const found=inspectCanvas(c,restore);
          if(found){r.info=found.info;r.restored=found.restored;}
          else if(legacy&&c.width%8===0&&c.height%8===0&&c.width*c.height<=2500000)r.legacy=J.extract(ctx(c).getImageData(0,0,c.width,c.height).data,c.width,c.height);
        }catch(e){r.error=e.message||'Unable to read image.';}
        hunt.records.push(r);inventory(r);$('hunt-progress').value=hunt.records.length;updateMetrics();
      }
      hunt.results=H.match(hunt.records);showHuntResults();updateMetrics();
      if(legacy&&!hunt.cancel){
        const candidates=hunt.records.filter(r=>r.legacy);let compared=0,best=[];
        for(let i=0;i<candidates.length&&!hunt.cancel;i++)for(let j=i+1;j<candidates.length&&!hunt.cancel;j++){
          const a=candidates[i],b=candidates[j];if(a.width!==b.width||a.height!==b.height)continue;
          const r=H.legacyScore(a.legacy,b.legacy);compared++;if(r&&r.score>=65){best.push({...r,a:a.name,b:b.name});best.sort((x,y)=>y.score-x.score);if(best.length>8)best.pop();}
          if(compared%25===0){status('hunt-status','Ranking legacy pairs: '+compared+' compared…');await pause();}
        }
        hunt.legacy=best;showLegacy();
      }
      const verified=hunt.results.filter(r=>r.ok).length;status('hunt-status',(hunt.cancel?'Scan stopped. ':'Scan complete. ')+hunt.records.length+' images inspected; '+verified+' verified pair(s).',verified?'success':'');
      $('hunt-report').disabled=!hunt.records.length;
    }finally{hunt.running=false;queueUI();}
  }
  function report(){
    const data={version:'2.1.0',scanned:hunt.records.length,results:hunt.results,inventory:hunt.records.map(r=>({name:r.name,width:r.width,height:r.height,id:r.info?.id,role:r.info?.role,restored:r.restored,error:r.error})),legacyCandidates:hunt.legacy.map(r=>({a:r.a,b:r.b,score:r.score}))};
    const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download='memeoverlap-hunter-report.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  function resetHunt(){
    if(hunt.running)return;hunt.queue=[];hunt.records=[];hunt.results=[];hunt.legacy=[];$('hunt-files').value='';$('hunt-inventory').replaceChildren();$('hunt-results').replaceChildren(node('div','empty-hunt','Matching A/B shares and verified messages will appear here.'));$('legacy-panel').hidden=true;$('hunt-progress').value=0;$('hunt-report').disabled=true;updateMetrics();queueUI();status('hunt-status','Add the images you want to investigate.');
  }
  function demoHunt(){
    if(hunt.running)return;
    resetHunt();
    for(const d of window.HunterDemo||[]){const binary=atob(d.data),bytes=Uint8Array.from(binary,ch=>ch.charCodeAt(0));const blob=new Blob([bytes],{type:'image/jpeg'});hunt.queue.push({name:d.name,file:blob});}
    queueUI();if(hunt.queue.length)scan();else status('hunt-status','Demo images are missing. Add your own files.','error');
  }
  $('hunt-files').addEventListener('change',e=>{addFiles(e.target.files);e.target.value='';});
  $('hunt-start').addEventListener('click',scan);$('hunt-clear').addEventListener('click',resetHunt);$('hunt-demo').addEventListener('click',demoHunt);$('hunt-cancel').addEventListener('click',()=>{hunt.cancel=true;status('hunt-status','Stopping after the current image…');});$('hunt-report').addEventListener('click',report);
  queueUI();

  clear($('share-a'));clear($('share-b'));clear($('reveal-canvas'),320,240,'Generate shares to reveal');
  clear($('decode-result'),320,240,'Combine both shares');
  restoreSamples();
})();
