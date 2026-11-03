// Кроп с подписанной сеткой (координаты полного кадра) — замер линий фасадов и точки схода для horizonY плит вида (0 кр.).
// Запуск: node grid-crop.cjs <in> <out.jpg> x y w h [scale=1] [step=25]
const sharp = require('./node_modules/sharp');
const [, , inp, outp, X, Y, W, H, SC, ST] = process.argv; const x=+X,y=+Y,w=+W,h=+H,sc=+(SC||1),st=+(ST||25);
(async()=>{
  const img = await sharp(inp).extract({left:x,top:y,width:w,height:h}).resize({width:Math.round(w*sc)}).png().toBuffer();
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w*sc)}" height="${Math.round(h*sc)}">`;
  for (let gx=Math.ceil(x/st)*st; gx<x+w; gx+=st){const px=(gx-x)*sc; svg+=`<line x1="${px}" y1="0" x2="${px}" y2="${h*sc}" stroke="cyan" stroke-width="1"/><text x="${px+2}" y="12" font-size="11" fill="cyan">${gx}</text>`;}
  for (let gy=Math.ceil(y/st)*st; gy<y+h; gy+=st){const py=(gy-y)*sc; svg+=`<line x1="0" y1="${py}" x2="${w*sc}" y2="${py}" stroke="yellow" stroke-width="1"/><text x="2" y="${py-2}" font-size="11" fill="yellow">${gy}</text>`;}
  svg += '</svg>';
  await sharp(img).composite([{input:Buffer.from(svg)}]).jpeg({quality:88}).toFile(outp);
})();
