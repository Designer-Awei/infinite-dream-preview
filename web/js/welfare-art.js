// Reused approved gift drawing from WeChat reward-art.mjs. Render once; CSS animates the cached bitmap.
function paint(g,shape,colors,axis=[0,0,0,160],edge,width=3){
 g.beginPath()
 for(const p of shape){
  if(p.length===2) g.lineTo(...p)
  else if(p.length===4) g.quadraticCurveTo(...p)
  else g.bezierCurveTo(...p)
 }
 g.closePath()
 if(typeof colors==='string')g.fillStyle=colors
 else {
  const gradient=g.createLinearGradient(...axis)
  colors.forEach((c,i)=>gradient.addColorStop(i/(colors.length-1),c))
  g.fillStyle=gradient
 }
 g.fill()
 if(edge){g.strokeStyle=edge;g.lineWidth=width;g.stroke()}
}
function present(g){
 g.lineJoin='round'
 const p=(shape,c,a,e,w)=>paint(g,shape,c,a,e,w)
 const gold=['#ffe143','#ffad00','#e37300'],red=['#ff4052','#fa0026','#b2001d']
 p([[11,52],[148,51],[145,117],[74,151],[66,151],[14,117]],gold,[14,61,134,131],'#85300a',6)
 p([[69,85],[147,52],[145,117],[70,150]],['#9e4000','#ee9000','#be5900'],[105,75,118,140])
 p([[15,79],[69,108],[145,80],[146,64],[13,60]],'#81290099')
 p([[32,81],[53,92],[54,141],[34,128]],red,[32,112,54,112])
 p([[96,94],[122,82],[120,129],[96,140]],['#ba001a','#f40021','#990018'],[96,90,122,100])
 p([[68,103],[72,104],[71,148],[68,149]],'#ffdb52')
 p([[6,42],[81,13],[154,45],[152,72],[69,104],[8,73]],gold,[22,47,136,93],'#9a4200',5)
 p([[69,74],[153,45],[151,72],[69,102]],['#ffbf09','#bb5b00'],[70,84,150,69])
 p([[7,42],[81,13],[153,45],[69,76]],['#ffbd00','#ffed62','#ffad00'],[32,26,139,50],'#ffe266',3)
 p([[7,43],[69,74],[152,45],[69,80]],'#fff292')
 p([[27,54],[106,24],[126,33],[51,65],[52,94],[28,82]],red,[26,61,51,64])
 p([[34,31],[57,22],[127,55],[126,82],[97,93],[98,66]],red,[98,70,127,72])
 p([[29,49],[84,30],[130,49],[76,69]],'#6a091580')
 for(const side of [-1,1]){
  g.save();g.translate(77,0);g.scale(side,1)
  p([[0,26],[26,-1,36,4,39,17],[44,49],[43,56,17,52,0,39]],red,[18,8,29,54],'#990419',4)
  p([[4,35],[27,35,39,40,43,47],[42,54,18,50,4,40]],['#770019','#ea001a'],[23,37,22,51])
  p([[8,22],[26,4,34,6,36,14],[28,10,21,17,12,25]],'#ff8290')
  g.restore()
 }
 p([[65,25],[69,19,85,19,89,25],[92,42],[87,48,69,48,64,42]],red,[80,22,78,46],'#ac0616',3)
}
export function giftCanvas() {const c=document.createElement("canvas");c.width=c.height=160;present(c.getContext("2d"));return c;}
