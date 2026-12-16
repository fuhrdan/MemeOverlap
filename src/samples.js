/* Original sample meme illustrations, drawn entirely in canvas. */
(function(){
  'use strict';
  const W=640,H=480;
  function make(kind){
    const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
    const a=kind==='a';
    const grad=g.createLinearGradient(0,0,W,H);
    grad.addColorStop(0,a?'#064e61':'#673183');grad.addColorStop(1,a?'#19b8a8':'#ee835f');
    g.fillStyle=grad;g.fillRect(0,0,W,H);
    // Comic rays and halftone frame.
    g.save();g.translate(320,244);
    for(let i=0;i<16;i++){g.rotate(Math.PI/8);g.fillStyle='rgba(255,255,255,0.11)';g.beginPath();g.moveTo(0,0);g.lineTo(740,-34);g.lineTo(740,34);g.fill();}
    g.restore();
    for(let y=94;y<400;y+=24)for(let x=10;x<630;x+=24){g.fillStyle='rgba(0,0,0,.12)';g.beginPath();g.arc(x,y,2.8,0,Math.PI*2);g.fill();}
    g.lineJoin='round';g.lineWidth=9;g.strokeStyle='#101827';
    const round=(x,y,w,h,r,fill)=>{g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=fill;g.fill();g.stroke();};
    const oval=(x,y,rx,ry,fill)=>{g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fillStyle=fill;g.fill();g.stroke();};
    if(a){
      // A perplexed little robot in a developer headset.
      g.beginPath();g.moveTo(320,133);g.lineTo(320,101);g.stroke();oval(320,94,14,14,'#f7ee84');
      round(154,209,45,80,15,'#f9c66c');round(445,209,45,80,15,'#f9c66c');
      round(181,139,278,208,42,'#f6d37a');round(212,184,216,92,24,'#162e3b');
      g.fillStyle='#88fcdd';g.beginPath();g.arc(274,227,13,0,Math.PI*2);g.arc(365,227,13,0,Math.PI*2);g.fill();
      round(277,298,87,18,8,'#b58e4e');round(263,350,114,46,22,'#f3a55b');
      g.beginPath();g.moveTo(456,246);g.quadraticCurveTo(495,329,414,329);g.stroke();oval(410,329,13,9,'#14202e');
    }else{
      // A mischievous alien with a coffee cup.
      oval(319,239,140,108,'#9ce2a9');
      oval(241,225,33,43,'#17313a');oval(397,225,33,43,'#17313a');
      g.fillStyle='#fff';g.beginPath();g.arc(251,211,9,0,Math.PI*2);g.arc(408,211,9,0,Math.PI*2);g.fill();
      g.beginPath();g.moveTo(278,281);g.quadraticCurveTo(319,302,361,281);g.stroke();
      g.beginPath();g.moveTo(243,151);g.lineTo(207,125);g.moveTo(393,151);g.lineTo(427,125);g.stroke();
      oval(201,120,13,13,'#ebf68b');oval(433,120,13,13,'#ebf68b');
      oval(405,350,56,30,'#9ce2a9');round(370,307,86,76,12,'#f9d998');
      g.beginPath();g.arc(456,336,22,-Math.PI/2,Math.PI/2);g.stroke();
      g.strokeStyle='#fff3cb';g.lineWidth=5;g.beginPath();g.moveTo(398,293);g.quadraticCurveTo(386,279,402,266);g.moveTo(426,293);g.quadraticCurveTo(414,279,430,266);g.stroke();
    }
    function caption(s,y){
      g.textAlign='center';g.textBaseline='middle';g.font='900 42px Impact, Arial Black, sans-serif';
      let size=42;while(g.measureText(s).width>W-40){g.font='900 '+(--size)+'px Impact, Arial Black, sans-serif';}
      g.strokeStyle='#101420';g.lineWidth=8;g.strokeText(s,W/2,y);g.fillStyle='#fff';g.fillText(s,W/2,y);
    }
    caption(a?'ME: ONE MORE BUG':'THE BUILD PASSED',47);
    caption(a?'FAMOUS LAST WORDS':'ON MY MACHINE',435);
    return c;
  }
  window.MemeSamples={make};
})();
