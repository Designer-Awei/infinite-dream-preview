// Regenerate the final 64x26 companion island. Grass pixels are preserved verbatim;
// only the connected rock silhouette is generated from the shared art profile.
import {writeFileSync} from "node:fs";
import {deflateSync} from "node:zlib";
import {fileURLToPath} from "node:url";
import {islandRockDepth,islandRockColor} from "../web/js/islandrock.mjs";
const width=64,height=26;
const grassRows=[
  "0000000000000000000000000000000000000000000000000000000000000000",
  "0000000000000000000000000000000515000000000000000000000000000000",
  "0000000000000000051112333333333333333333333111150000000000000000",
  "0000000000052213333333222222111111122222221333333322250000000000",
  "0000000051333332222221111111222222211111112222222133333150000000",
  "0000052333111122222221111111222222211111112222222111111333250000",
  "0000523111111122222221111111222222211111112222222111111122225000",
  "0005222111111122222221111111222222211111112222222111111122222500",
  "0051111224422211111112222222111111122222221111111442222211111150",
  "0005111224422211111112222222111111122222221111111442222211111500",
  "0000511222222211111112222222111111122222221111111222222211115000",
  "0000051222222214411112222222111111122222221111111222222211150000",
  "0000000051111124422221111111222222211111112222222111114450000000",
  "0000000000051122222221111111222222211111112222222111154400000000",
  "0000000000000000052221111111222222211111112222250000000000000000",
  "0000000000000000000000000000000525000000000000000000000000000000"
];
const grassColors=["#78c850","#6fbf48","#9ae070","#4f9a34","#2d211a"];
const data=Buffer.alloc(width*height*4);
function set(x,y,color){if(x<0||x>=width||y<0||y>=height)return;const n=(y*width+x)*4;for(let j=0;j<3;j++)data[n+j]=parseInt(color.slice(1+j*2,3+j*2),16);data[n+3]=255;}
for(let x=0;x<width;x++){
  let front=-1;
  for(let y=0;y<grassRows.length;y++)if(grassRows[y][x]!=="0")front=y;
  if(front<0)continue;
  const pos=(x-31.5)/30.5,depth=Math.min(height-1-front,islandRockDepth(pos,11));
  for(let y=0;y<=depth;y++)set(x,front+y,islandRockColor(pos,y,depth));
}
for(let y=0;y<grassRows.length;y++)for(let x=0;x<width;x++){const n=Number(grassRows[y][x]);if(n)set(x,y,grassColors[n-1]);}
const crc=b=>{let c=0xffffffff;for(const v of b){c^=v;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;};
function chunk(type,body){const b=Buffer.concat([Buffer.from(type),body]),out=Buffer.alloc(4);out.writeUInt32BE(body.length);const tail=Buffer.alloc(4);tail.writeUInt32BE(crc(b));return Buffer.concat([out,b,tail]);}
const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
const scan=Buffer.concat(Array.from({length:height},(_,i)=>Buffer.concat([Buffer.from([0]),data.slice(i*width*4,(i+1)*width*4)])));
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",header),chunk("IDAT",deflateSync(scan,{level:9})),chunk("IEND",Buffer.alloc(0))]);
writeFileSync(fileURLToPath(new URL("../web/assets/ui/lobby-companion-island.png",import.meta.url)),png);
