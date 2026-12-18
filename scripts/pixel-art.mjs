// Original, reproducible pixel illustrations. No sampled reference pixels or external image inputs.
const mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
const rgb=c=>'#'+c.map(v=>Math.max(0,Math.min(255,v)).toString(16).padStart(2,'0')).join('');
const hash=(x,y)=>{const n=Math.sin(x*31.7+y*83.9)*48731.5;return n-Math.floor(n)};
class Pixels{
 constructor(){this.p=Array.from({length:64},()=>Array(64).fill(null))}
 put(x,y,c){x=Math.round(x);y=Math.round(y);if(x>=0&&x<64&&y>=0&&y<64)this.p[y][x]=c}
 rect(x,y,w,h,c){for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)this.put(i,j,c)}
 poly(points,c){for(let y=0;y<64;y++)for(let x=0;x<64;x++){let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const[a,b]=points[i],[d,e]=points[j];if((b>y)!==(e>y)&&x<(d-a)*(y-b)/(e-b)+a)inside=!inside}if(inside)this.put(x,y,typeof c==='function'?c(x,y):c)}}
 oval(cx,cy,rx,ry,light,dark){for(let y=Math.floor(cy-ry);y<=cy+ry;y++)for(let x=Math.floor(cx-rx);x<=cx+rx;x++){const dx=(x-cx)/rx,dy=(y-cy)/ry;if(dx*dx+dy*dy<=1){const f=Math.max(0,Math.min(1,.36+dx*.18+dy*.28+(hash(x,y)-.5)*.15));this.put(x,y,Array.isArray(light)?rgb(mix(light,dark,f)):light)}}}
 line(points,color,width=1){for(let i=1;i<points.length;i++){const[a,b]=points[i-1],[c,d]=points[i],steps=Math.ceil(Math.hypot(c-a,d-b)*2);for(let n=0;n<=steps;n++)this.rect(Math.round(a+(c-a)*n/steps),Math.round(b+(d-b)*n/steps),width,width,color)}}
 curve(a,b,c,d,col,width=1){const ps=[];for(let i=0;i<=60;i++){const t=i/60,q=1-t;ps.push([q*q*q*a[0]+3*q*q*t*b[0]+3*q*t*t*c[0]+t*t*t*d[0],q*q*q*a[1]+3*q*q*t*b[1]+3*q*t*t*c[1]+t*t*t*d[1]])}this.line(ps,col,width)}
 svg(){let body='';for(let y=0;y<64;y++)for(let x=0;x<64;){const c=this.p[y][x];let end=x+1;while(end<64&&this.p[y][end]===c)end++;if(c)body+=`<path fill="${c}" d="M${x} ${y}h${end-x}v1H${x}z"/>`;x=end}return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" shape-rendering="crispEdges">${body}</svg>`}
}
// The mascot: a rolling puck with a small cartoon face. kind: 'red' (default), 'gold', 'evil'.
export function puck(kind='red'){
 const p=new Pixels(),gold=kind==='gold',evil=kind==='evil';
 const top=gold?[255,214,110]:evil?[232,70,70]:[58,62,70],side=gold?[176,116,10]:evil?[120,10,10]:[14,15,19],rim=gold?'#7a4e06':evil?'#4a0404':'#000000';
 p.oval(32,30,24,13,top,side);
 p.rect(8,30,48,8,rim);
 p.oval(32,38,24,13,mix(top,[0,0,0],.4),mix(side,[0,0,0],.35));
 p.oval(32,30,24,13,top,side);
 for(const a of [0,72,144,216,288]){const x=32+Math.cos(a*Math.PI/180)*15,y=30+Math.sin(a*Math.PI/180)*7.5;p.oval(x,y,3,1.6,rgb(mix(top,[0,0,0],.25)),rgb(mix(side,[0,0,0],.25)));}
 const eye=evil?'#ffd166':'#101317',cheek=evil?'#ffb703':gold?'#fff3cf':'#aee9ff';
 p.oval(24,27,3,3,'#f4f8ff',[200,210,220]);p.oval(40,27,3,3,'#f4f8ff',[200,210,220]);
 p.put(24,27,eye);p.put(40,27,eye);
 if(evil){p.line([[21,23],[27,25]],'#2a0404',2);p.line([[43,23],[37,25]],'#2a0404',2);p.curve([24,35],[29,31],[35,31],[40,35],'#2a0404',2);}
 else{p.rect(23,34,2,2,cheek);p.rect(39,34,2,2,cheek);p.curve([25,34],[29,38],[35,38],[39,34],rim,2);}
 return p.svg();
}
// Hockey stick: shaft + blade, with a taped grip.
export function stick(){
 const p=new Pixels(),wood=[196,142,84],dark=[122,80,40];
 p.line([[14,10],[46,52]],'#1c130a',8);
 p.line([[14,10],[46,52]],rgb(wood),6);
 for(let i=0;i<5;i++){const t=i/4,x=14+(46-14)*t*.22,y=10+(52-10)*t*.22;p.line([[x-3,y-2],[x+3,y+2]],'#e8e8ec',2);}
 p.poly([[44,48],[58,44],[60,50],[46,58],[40,56]],rgb(dark));
 p.poly([[44,48],[57,45],[58,47],[45,51]],rgb(wood));
 p.rect(12,8,6,6,'#101317');
 return p.svg();
}
// Ice skate: boot + curved blade.
export function skate(){
 const p=new Pixels(),hi=[235,240,247],lo=[150,162,178],edge='#0d1118';
 p.poly([[14,24],[20,16],[34,14],[46,18],[50,26],[48,34],[44,38],[18,38],[13,34]],edge);
 p.poly([[16,24],[21,18],[33,16],[44,19],[47,26],[45,32],[42,36],[19,36],[15,32]],(x,y)=>rgb(mix(hi,lo,Math.min(1,(y-16)/22))));
 for(let i=0;i<4;i++)p.line([[22+i*5,18],[25+i*5,24]],'#ff3b3b',1);
 p.rect(17,36,29,3,edge);
 p.curve([14,40],[18,52],[44,52],[50,40],edge,3);
 p.curve([14,40],[18,50],[44,50],[50,40],'#dfe6ee',1);
 return p.svg();
}
// Goal net: posts, crossbar and a diamond mesh.
export function net(){
 const p=new Pixels(),post='#e8f1ff',frame='#1b3050';
 p.rect(10,10,5,44,post);p.rect(49,10,5,44,post);p.rect(10,10,44,5,post);
 p.poly([[15,14],[49,14],[58,48],[46,52],[15,52],[6,48]],frame);
 for(let x=15;x<=55;x+=8)p.line([[x,15],[x>34?x-8:x+8,51]],'#7d93b8',1);
 for(let y=18;y<=48;y+=8)p.line([[12,y],[52,y]],'#7d93b8',1);
 p.rect(10,10,5,44,post);p.rect(49,10,5,44,post);p.rect(10,10,44,5,post);
 return p.svg();
}
// Goalie-mask-style helmet: dome plus cage.
export function helmet(){
 const p=new Pixels(),hi=[240,243,248],lo=[176,184,196],edge='#0e1420';
 p.poly([[14,34],[16,20],[26,10],[40,10],[50,20],[52,34],[50,42],[14,42]],edge);
 p.oval(32,26,18,16,hi,lo);
 p.rect(14,34,38,8,edge);
 for(let x=18;x<=46;x+=6)p.line([[x,30],[x,46]],'#1b3050',2);
 for(let y=32;y<=44;y+=5)p.line([[16,y],[48,y]],'#1b3050',2);
 p.rect(30,8,4,6,'#ff3b3b');
 return p.svg();
}
// Trophy cup: bowl, handles, stem and base.
export function cup(){
 const p=new Pixels(),hi=[255,224,150],lo=[200,146,22],edge='#7a4e06';
 p.poly([[20,14],[44,14],[42,34],[36,40],[28,40],[22,34]],(x,y)=>rgb(mix(hi,lo,Math.min(1,(y-14)/26))));
 p.line([[20,14],[44,14],[42,34],[36,40],[28,40],[22,34],[20,14]],edge,1);
 p.poly([[12,18],[20,16],[20,28],[14,30],[10,26]],(x,y)=>rgb(mix(hi,lo,.5)));
 p.poly([[52,18],[44,16],[44,28],[50,30],[54,26]],(x,y)=>rgb(mix(hi,lo,.5)));
 p.rect(30,40,4,8,edge);
 p.poly([[22,48],[42,48],[46,54],[18,54]],edge);
 p.rect(16,54,32,4,edge);
 p.rect(25,18,3,10,'#fff3cf');
 return p.svg();
}
