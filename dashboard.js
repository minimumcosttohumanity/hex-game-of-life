const $=id=>document.getElementById(id)
const colors=['#162232','#563a83','#9858cb','#bf83ff','#d9baff','#d7f7ff','#94f9dc','#50ff92']
colors.forEach((c,i)=>{
  $('key').innerHTML+='<span style="background:'+c+';color:'+(i<=2?'white':'#151829')+'">'+i+'</span>'
  if(i>0&&i<7)$('logo').innerHTML+='<ellipse cy="-10" rx="4.3" ry="9" transform="rotate('+60*i+')" fill="'+c+'"/>'
})
const habitat=landscape(terrain)
const names=['Water','Plain','Hills','Mountains']
const rules={},specs=[
 ...names.flatMap((name,t)=>[
   ['birth'+t,name+' growth',0,100,[0,10,8,4][t],'%'],
   ['loss'+t,name+' decay',0,100,[15,10,12,15][t],'%']
 ]),
 ['foothills','Sea-facing foothills',1,40,16,'×','Favours plains 1–4 steps from high ground on the side facing the outer ocean.'],
 ['reductions','Harvest per spawner',0,100,2,'','Set to 0 to disable'],
 ['reduceRadius','Harvest radius',0,74,10,' steps','Distances wrap across map edges'],
 ['target','Target per 2,500 hexes',0,200,50,''],
 ['radius','Density radius',1,74,28,' steps','Distance from each hex, wrapping across edges'],
 ['tolerance','Density tolerance',0,100,10,'%','New independent blooms require density below the lower limit.'],
 ['seeds','New bloom chance',0,10,.5,'%','Per empty foothill at zero density. Other sites receive a lower chance.'],
 ['spread','Adjacent bloom chance',0,100,1.5,'%','Per occupied hex at target density. Each success seeds one empty neighbour.'],
 ['response','Density response',0,6,3,'','Scales growth and spread with local and map-wide occupancy. Zero disables scaling.']

]
for(const [id,title,lo,hi,val,unit,tip] of specs){
  const group=/^(birth|loss)/.test(id)?'rates':id==='foothills'?'coast':
    id==='reductions'||id==='reduceRadius'?'reductionControls':'controls'
  $(group).insertAdjacentHTML('beforeend','<label><span class="row">'+title+'<output id="'+id+'Val"></output></span><input type="range" step="'+(id==="seeds"||id==="spread"?0.1:1)+'" id="'+id+'" min="'+lo+'" max="'+hi+'" value="'+val+'"></label>'+(tip?'<div class="hint">'+tip+'</div>':''))
}
function read(changed){
  rules.includeProtected=$('includeProtected').checked
  for(const [id,,,,,unit] of specs){
    rules[id]=+$(id).value
    $(id+'Val').textContent=rules[id]+unit
  }
  habitat.birth=names.map((_,t)=>rules['birth'+t]/100)
  habitat.decay=names.map((_,t)=>rules['loss'+t]/100)
  habitat.preference=rules.foothills-1
  if(g)draw()
}
for(const [id] of specs)$(id).oninput=()=>read(id)
$('includeProtected').onchange=()=>read()
$('defaults').onclick=()=>{for(const [id,,,,v] of specs)$(id).value=v;$('includeProtected').checked=false;read()}
const map=$('map'),ctx=map.getContext('2d'),bg=document.createElement('canvas')
bg.width=map.width;bg.height=map.height
const base=bg.getContext('2d'),hex=new Path2D(),dy=Math.sqrt(3)*8
for(let a=0;a<6;a++)hex.lineTo(8.7*Math.sin(a*Math.PI/3),8.7*Math.cos(a*Math.PI/3))
hex.closePath()
const ground=['#143e62','#254a40','#655331','#655e72']
const allowed=names.map((name,t)=>{
  const label=document.createElement('label')
  label.innerHTML='<input type="checkbox" '+(t?'checked':'')+'><span class="swatch" style="background:'+ground[t]+'"></span>'+name
  $('land').append(label)
  return label.firstChild
})
const xy=Array.from({length:size},(_,i)=>{
  const row=Math.floor(i/N),x=8+16*(i%N)+8*(row%2),y=12+dy*row
  base.setTransform(0,1,1,0,y,x);base.fillStyle=ground[habitat.land[i]];base.fill(hex)
  return [x,y]
})
function at(i){ctx.setTransform(0,1,1,0,xy[i][1],xy[i][0])}
let until=0,outlineKey='',outlines
function drawEffects(){
  if(!$('effects').checked)return
  const key=[rules.reduceRadius,...g.sources.keys()].join(',')
  if(key!==outlineKey){
    outlineKey=key
    outlines=new Path2D()
    for(const center of g.sources.keys()){
      const zone=new Set()
      forEachHexRow(center,rules.reduceRadius,(base,start,end)=>{
        for(let x=start;x<end;x++)zone.add(base+x%N)
      })
      for(const i of zone){
        const [x,y]=xy[i]
        for(let a=0;a<6;a++){
          if(zone.has(neighbors[i][[5,1,3,2,0,4][a]]))continue
          const u=Math.sin((a+.5)*Math.PI/3),v=Math.cos((a+.5)*Math.PI/3)
          outlines.moveTo(y+8*v+4.62*u,x+8*u-4.62*v)
          outlines.lineTo(y+8*v-4.62*u,x+8*u+4.62*v)
        }
      }
    }
  }
  ctx.resetTransform()
  ctx.strokeStyle='#ff998b';ctx.lineWidth=3;ctx.stroke(outlines)
  if(performance.now()<until){
    ctx.fillStyle='#ff564e';ctx.strokeStyle='#fff1dd';ctx.lineWidth=3
    for(const i of g.hits){at(i);ctx.fill(hex);ctx.stroke(hex)}
  }
}
$('effects').onchange=()=>draw()
function draw(){
  ctx.resetTransform();ctx.clearRect(0,0,map.width,map.height);ctx.drawImage(bg,0,0)
  ctx.shadowBlur=15
  for(let i=0;i<size;i++)if(g.cells[i]){
    at(i)
    ctx.fillStyle=ctx.shadowColor=colors[g.cells[i]]
    ctx.fill(hex)
  }
  ctx.shadowBlur=0
  for(const i of g.protected){
    at(i)
    ctx.strokeStyle='#ffcf75'
    ctx.lineWidth=2
    for(let a=0;a<6;a++){
      const x=Math.sin((a+.5)*Math.PI/3),y=Math.cos((a+.5)*Math.PI/3)
      const direction=[5,1,3,2,0,4][a]
      if(g.protected.has(neighbors[i][direction]))continue
      ctx.beginPath()
      ctx.moveTo(8*x-4.62*y,8*y+4.62*x)
      ctx.lineTo(8*x+4.62*y,8*y-4.62*x)
      ctx.stroke()
    }
  }
  drawEffects()
  for(const i of g.sources.keys()){
    at(i)
    ctx.lineWidth=4;ctx.strokeStyle='#ffd578';ctx.stroke(hex)
    ctx.fillStyle='#ffd578';ctx.fillRect(-3,-3,6,6)
  }
  $('points').textContent=g.sources.size+' / 4'
  stats()
}
let g,historyData=[],running,last=0,placing=false
const heat=$('heat').getContext('2d'),pixels=heat.createImageData(N,N)
function stats(){
  $('mass').textContent=g.cells.reduce((sum,b)=>sum+b,0).toLocaleString()+' biomass'
  $('reduced').textContent='Harvest last round · '+g.reduced
  const r=rules.radius,area=1+3*r*(r+1),field=g.measure(r)
  const expected=rules.target*area/2500,band=expected*rules.tolerance/100
  const mean=g.count*area/size
  let variance=0
  const blue=[84,128,235],green=[92,209,176],orange=[248,157,81]
  for(let i=0;i<size;i++){
    const delta=field[i]-expected
    variance+=(field[i]-mean)**2
    const rgb=delta < -band?blue:delta>band?orange:green
    const scale=.68+.32*Math.min(1,Math.abs(delta)/Math.max(1,expected*.5))
    for(let c=0;c<3;c++)pixels.data[4*((i%N)*N+Math.floor(i/N))+c]=rgb[c]*scale
    pixels.data[4*((i%N)*N+Math.floor(i/N))+3]=255
  }
  heat.putImageData(pixels,0,0)
  $('area').textContent=area.toLocaleString()+' hexes'
  $('variation').textContent='Mean '+mean.toFixed(1)+' cells · SD '+Math.sqrt(variance/size).toFixed(1)
  $('gen').textContent=g.tick.toLocaleString()
  $('pop').textContent=g.count.toLocaleString()
  $('goal').textContent='Target '+rules.target*9
  $('density').textContent=(g.count/9).toFixed(1)+' / 2,500'
  const c=$('chart').getContext('2d'),goal=rules.target*9
  const top=Math.max(1,goal,...historyData)*1.14,y=n=>162-158*n/top
  c.clearRect(0,0,600,164)
  c.setLineDash([9,8]);c.strokeStyle='#929ab3';c.lineWidth=2
  c.beginPath();c.moveTo(0,y(goal));c.lineTo(600,y(goal));c.stroke()
  c.setLineDash([]);c.beginPath()
  historyData.forEach((v,i)=>c.lineTo(600-(historyData.length-1-i)*5,y(v)))
  c.lineWidth=3;c.strokeStyle='#72ebca';c.stroke()
  c.lineTo(600,164);c.lineTo(600-(historyData.length-1)*5,164)
  const fill=c.createLinearGradient(0,0,0,164)
  fill.addColorStop(0,'#72ebca45');fill.addColorStop(1,'#72ebca00');c.fillStyle=fill;c.fill()
}
function advance(){
  g.step(rules);until=g.hits.length?performance.now()+220:0;historyData.push(g.count);if(historyData.length>120)historyData.shift()
}
function run(on){
  if(on)setPlacement(false)
  running=on;$('play').textContent=on?'Ⅱ  Pause':'▶  Play'
  $('status').textContent=on?'● Running':'○ Paused'
}
function setPlacement(on){
  placing=on
  $('place').setAttribute('aria-pressed',String(on))
  $('place').textContent=on?'Done':'Place spawners'
  $('help').textContent=on?'Click to add or remove. Step to see the first pulse.':'Gold outlines mark radius 2. Clear keeps spawners.'
  document.querySelector('.legend span:last-child').textContent=on?'Click to toggle a spawner':'150 × 150 · Drag to plant'
}
$('place').onclick=()=>{run(false);setPlacement(!placing)}
function reset(seed){
  g=new Garden(g?.sources.keys(),habitat);historyData=[]
  until=0
  historyData.push(0)
  run(seed)
  draw()
}
$('reset').onclick=()=>reset(true)
$('clear').onclick=()=>reset(false)
$('play').onclick=()=>run(!running)
$('step').onclick=()=>{run(false);advance();draw()}
function cellAt(e){
  const r=map.getBoundingClientRect(),row=Math.round(((e.clientX-r.left)*map.width/r.width-12)/dy)
  const col=Math.round(((e.clientY-r.top)*map.height/r.height-8-8*(row%2))/16)
  return row>=0&&row<N&&col>=0&&col<N?row*N+col:-1
}
map.onmousemove=e=>{
  const i=cellAt(e)
  if(i<0)return
  const type=habitat.land[i]
  const origin=habitat.border.has(i)?'Water border':scanned[i]==='1'?'Scanned':'Estimated'
  map.title='('+Math.floor(i/N)+', '+i%N+') '+names[type]+' · Biomass '+g.cells[i]+' · Age '+g.ages[i]+' · '+origin+(habitat.foothill[i]===1?' · Sea-facing foothill':'')
  map.style.cursor=(!g.fertility(i)||placing&&!allowed[type].checked)&&!(placing&&g.sources.has(i))?'not-allowed':'crosshair'
}
function paint(e){
  const i=cellAt(e)
  if(i>=0){
    if(placing){
      const type=habitat.land[i]
      if((!allowed[type].checked||!g.fertility(i))&&!g.sources.has(i)){
        $('help').textContent=!g.fertility(i)?names[type]+' growth is set to zero.':'Placement disabled on '+names[type]+'.'
        return
      }
      g.toggleSource(i)
      setPlacement(true)
    }else g.plant(i)
    draw()
  }
}
map.onpointerdown=e=>{map.setPointerCapture(e.pointerId);paint(e)}
map.onpointermove=e=>{if(!placing&&map.hasPointerCapture(e.pointerId))paint(e)}
function frame(t){
  if(until && t>=until){until=0;draw()}
  if(running&&t-last>=1000/+$('speed').value){advance();draw();last=t}
  requestAnimationFrame(frame)
}
read();reset(false);requestAnimationFrame(frame)



