// Cached, independently drawn pixel scenery: a rink corridor stretching away from
// the camera, not a body of water. All geometry is generated here.
const n=i=>{const v=Math.sin(i*91.37+18.9)*43758.54;return v-Math.floor(v)};
const step=v=>Math.round(v/2)*2;
function poly(c,points,color){c.fillStyle=color;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(step(x),step(y)):c.moveTo(step(x),step(y)));c.closePath();c.fill()}
// Dasher boards running down both edges, converging slightly toward the far end.
function boards(c,y,h,color,glassColor){
  poly(c,[[0,y],[46,y],[18,y+h],[0,y+h]],color);poly(c,[[384,y],[338,y],[366,y+h],[384,y+h]],color);
  poly(c,[[0,y],[46,y],[18,y+10],[0,y+10]],glassColor);poly(c,[[384,y],[338,y],[366,y+10],[384,y+10]],glassColor);
}
function faceoffCircle(c,cx,cy,r,color){c.strokeStyle=color;c.lineWidth=3;c.beginPath();c.arc(cx,cy,r,0,Math.PI*2);c.stroke();c.fillStyle=color;c.beginPath();c.arc(cx,cy,4,0,Math.PI*2);c.fill()}
function crowd(c,x,y,w,count,color){for(let i=0;i<count;i++){const xx=x+n(i+x+y)*w,yy=y+n(i+y+5)*8;c.fillStyle=color;c.fillRect(step(xx),step(yy),3,3)}}
function netMesh(c,x,y,w,h,color){c.strokeStyle=color;c.lineWidth=1;for(let i=0;i<=w;i+=11){c.beginPath();c.moveTo(x+i,y);c.lineTo(x+i-8,y+h);c.stroke()}for(let j=0;j<=h;j+=11){c.beginPath();c.moveTo(x,y+j);c.lineTo(x+w,y+j-6);c.stroke()}}
function shimmer(c,width,height,seed,amount=1){for(let y=0;y<height;y++)for(let x=0;x<width;x++){const p=n(x*13+y*57+seed);if(p>.965){c.fillStyle=`rgba(255,255,255,${(.1+p*.3)*amount})`;c.fillRect(x,y,1,1)}else if(p<.02){c.fillStyle=`rgba(5,15,30,${.05*amount})`;c.fillRect(x,y,1,1)}}}
function top(c){const g=c.createLinearGradient(0,0,0,688);g.addColorStop(0,'#c7e7f7');g.addColorStop(.3,'#8fc3e0');g.addColorStop(.7,'#4f87ad');g.addColorStop(1,'#1f4463');c.fillStyle=g;c.fillRect(0,0,384,688);
 shimmer(c,384,688,1,1);
 boards(c,0,688,'#102236','#cfeaff55');
 // Blue line, then a faceoff circle pair, then the red line.
 c.fillStyle='#3b6bff';c.fillRect(0,210,384,7);
 faceoffCircle(c,96,320,34,'#d8324f');faceoffCircle(c,288,320,34,'#d8324f');
 c.fillStyle='#d8324f';c.fillRect(0,470,384,8);
 crowd(c,20,60,344,26,'#24344a55');
}
function mid(c){const g=c.createLinearGradient(0,0,0,688);g.addColorStop(0,'#2d5674');g.addColorStop(.4,'#193d58');g.addColorStop(.75,'#0f283d');g.addColorStop(1,'#071624');c.fillStyle=g;c.fillRect(0,0,384,688);shimmer(c,384,688,3,1.3);
 boards(c,0,688,'#0a1826','#8fc3e033');
 faceoffCircle(c,70,160,30,'#3b6bff77');faceoffCircle(c,314,160,30,'#3b6bff77');
 c.fillStyle='#3b6bff55';c.fillRect(0,420,384,6);
 crowd(c,20,30,344,34,'#13233888');
}
function trench(c){const g=c.createLinearGradient(0,0,0,688);g.addColorStop(0,'#13293d');g.addColorStop(.4,'#081726');g.addColorStop(1,'#01060d');c.fillStyle=g;c.fillRect(0,0,384,688);shimmer(c,384,688,8,1.1);
 boards(c,0,688,'#050d16','#2f506d22');
 // The goal mouth: posts, crossbar, and mesh, waiting at the end of the ice.
 c.fillStyle='#d8324f';c.fillRect(96,520,6,150);c.fillRect(282,520,6,150);c.fillRect(96,514,192,8);
 netMesh(c,102,522,180,146,'#e8f1ff3a');
 crowd(c,20,20,344,20,'#0c182688');
}
export class Seascape{
 constructor(){this.layers=[top,mid,trench].map(paint=>{const canvas=document.createElement('canvas');canvas.width=384;canvas.height=688;paint(canvas.getContext('2d'));return canvas});this.trenchMirror=document.createElement('canvas');this.trenchMirror.width=384;this.trenchMirror.height=688;const c=this.trenchMirror.getContext('2d');c.translate(0,688);c.scale(1,-1);c.drawImage(this.layers[2],0,0)}
 draw(ctx,w,h,worldY){for(const [index,start,end,alpha]of[[0,40,470,.5],[1,480,2620,.55],[2,2950,7060,.6]]){
  const topY=worldY(start),bottom=worldY(end);if(topY>h||bottom<0)continue;const scale=w/384,tileH=688*scale;
  ctx.save();
  for(let y=Math.max(0,topY);y<Math.min(h,bottom);){
   const sourceY=((y-topY)%tileH+tileH)%tileH,strip=Math.min(8,h-y,bottom-y,tileH-sourceY),fade=Math.max(0,Math.min(1,(y+strip/2-topY)/150,(bottom-y-strip/2)/150));
   const mirrored=index===2&&Math.floor((y-topY)/tileH)%2===1;ctx.globalAlpha=alpha*fade;ctx.drawImage(mirrored?this.trenchMirror:this.layers[index],0,sourceY/scale,384,strip/scale,0,y,w,strip+.5);y+=strip;
  }
  ctx.restore();
 }}
}
