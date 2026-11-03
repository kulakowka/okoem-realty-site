// Ровный свет на газоне (0 кр.): низкочастотная яркость газона тянется к целевой L*, мелкая фактура сохраняется.
// node lawneven.cjs in out targetL alpha y0 y1 [sigma=30] [maxGain=3]
// хрома компенсируется: c' = Y·g + (c·g − Y·g)·g^−0.6 (без «кислотной» зелени)
// gain = (Yt / blur(Y))^(alpha·smoothstep(y0,y1,y)), RGB × gain в линейном свете.
const sharp = require('./node_modules/sharp');
const [, , inp, outp, TL, AL, Y0, Y1, SG, MG] = process.argv;
const tl=+TL, al=+AL, y0=+Y0, y1=+Y1, sg=+(SG||30), mg=+(MG||3);
const lin=(c)=>{c/=255;return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;};
const enc=(v)=>{v=Math.max(0,Math.min(1,v));return Math.round(255*(v<=0.0031308?12.92*v:1.055*v**(1/2.4)-0.055));};
const Yof=(L)=>L>8?((L+16)/116)**3:L/903.3;
const ss=(e0,e1,v)=>{const t=Math.max(0,Math.min(1,(v-e0)/(e1-e0)));return t*t*(3-2*t);};
(async()=>{
 const {data,info}=await sharp(inp).removeAlpha().raw().toBuffer({resolveWithObject:true});
 const W=info.width,H=info.height; const LUT=new Float32Array(256).map((_,i)=>lin(i));
 const Y=new Float32Array(W*H); for(let i=0;i<W*H;i++) Y[i]=0.2126*LUT[data[i*3]]+0.7152*LUT[data[i*3+1]]+0.0722*LUT[data[i*3+2]];
 // blur via sharp on a 16-bit greyscale of Y
 const g16=Buffer.alloc(W*H*2); for(let i=0;i<W*H;i++) g16.writeUInt16LE(Math.round(Math.min(1,Y[i])*65535),i*2);
 const bl=null; // box blur (sharp grey16 raw blur unreliable)
 let Yb;
 if(bl&&bl.length===W*H*2){Yb=new Float32Array(W*H);for(let i=0;i<W*H;i++)Yb[i]=bl.readUInt16LE(i*2)/65535;}
 else { // fallback: box blur separable
  Yb=new Float32Array(W*H); const r=Math.round(sg*1.5); const tmp=new Float32Array(W*H);
  for(let y=0;y<H;y++){let a=0;for(let x=-r;x<=r;x++)a+=Y[y*W+Math.max(0,Math.min(W-1,x))];for(let x=0;x<W;x++){tmp[y*W+x]=a/(2*r+1);a+=Y[y*W+Math.min(W-1,x+r+1)]-Y[y*W+Math.max(0,x-r)];}}
  for(let x=0;x<W;x++){let a=0;for(let y=-r;y<=r;y++)a+=tmp[Math.max(0,Math.min(H-1,y))*W+x];for(let y=0;y<H;y++){Yb[y*W+x]=a/(2*r+1);a+=tmp[Math.min(H-1,y+r+1)*W+x]-tmp[Math.max(0,y-r)*W+x];}}
 }
 const Yt=Yof(tl); const out=Buffer.from(data); let gmax=0,gmin=9;
 for(let y=y0;y<H;y++){const k=al*ss(y0,y1,y); for(let x=0;x<W;x++){const i=y*W+x; let g=Math.max(1/mg,Math.min(mg,Yt/Math.max(1e-4,Yb[i]))); g=g**k; gmax=Math.max(gmax,g); gmin=Math.min(gmin,g);
  const Yg=Y[i]*g, cf=g**-0.6; for(let c=0;c<3;c++) out[i*3+c]=enc(Yg+(LUT[data[i*3+c]]*g-Yg)*cf);}}
 await sharp(out,{raw:{width:W,height:H,channels:3}}).png().toFile(outp);
 console.log(JSON.stringify({out:outp,targetL:tl,alpha:al,y0,y1,sigma:sg,gmax:+gmax.toFixed(2),gmin:+gmin.toFixed(2)}));
})();
