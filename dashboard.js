const $=id=>document.getElementById(id)
const selected=new URLSearchParams(location.search).get('model')
const model=['2','3'].includes(selected)?selected:'1'
const modelI=model==='1',modelIII=model==='3',patches=model!=='2'
const Simulation=modelI?EmergentGarden:modelIII?SeedGarden:Garden
$('model').value=model
$('model').onchange=()=>{location.search='?model='+$('model').value}
document.title='Hexbloom • Model '+'I'.repeat(Number(model))
$('seedPanel').hidden=!patches
if(modelI){
  $('seedHint').textContent='Growth and spread roll independently. CLAN HALLS stay active and add one biomass at the centre each turn. Their entire patch can decay from the first turn.'
  $('terrainHint').textContent='Seed chances apply per empty hex each round. Water cannot support biomass.'
  $('chartHint').textContent='Biomass per 2,500 land hexes · Last 120 generations'
  $('heatKey').innerHTML=$('heatKey').innerHTML.replace('Below range','Below target').replace('In range','At target').replace('Above range','Above target')
}
if(modelIII)$('terrainHint').textContent='Growth adds one unit per successful roll while the seed is active. Decay removes one after expiry. Zero growth blocks new biomass on that terrain.'
const colors=['#162232','#563a83','#9858cb','#bf83ff','#d9baff','#d7f7ff','#94f9dc','#50ff92']
colors.forEach((c,i)=>{
  $('key').innerHTML+='<span style="background:'+c+';color:'+(i<=2?'white':'#151829')+'">'+i+'</span>'
  if(i>0&&i<7)$('logo').innerHTML+='<ellipse cy="-10" rx="4.3" ry="9" transform="rotate('+60*i+')" fill="'+c+'"/>'
})
$('ringControl').hidden=$('ringHint').hidden=!modelI
$('ringControl').style.display=modelI?'block':'none'
const habitat=landscape(terrain)
const names=['Water','Plain','Hills','Mountains']
const rules={}
function parameterSpecs(model){
const modelI=model==='1',modelIII=model==='3'
const specs=modelI?[
 ['biomassTarget','Target biomass per 2,500 land hexes',1,2500,50,'','Random seeds taper to zero at the target. Decay begins above it.'],
 ['radius','Smoothing radius',1,74,30,' steps','Local biomass includes every unit in the wrapped neighbourhood, excluding CLAN HALL cores.'],
 ...names.map((name,t)=>['spawn'+t,name+' seeds',0,100,spawnDefaults[t],'%']),
 ['lifetime','Seed lifetime',1,100,100,' turns','Applies to new seeds.'],
 ['spread','Neighbour spread',0,100,12,'%','Chance to start a neighbour at one biomass.'],
 ['distanceFactor','Spread retained per step',0,100,40,'%','Each step from the original seed or permanent CLAN HALL multiplies the spread chance by this factor.'],
 ['biomassGrowth','Biomass growth',0,100,40,'%','Chance to add one biomass on the same active hex, up to seven.'],
 ['expiredDecay','Base biomass decay',0,100,0,'%','At twice the target, decay equals this chance. Applies to permanent and expired patches.'],
 ['reductions','Breeders per CLAN HALL',0,100,10,'','Set to 0 to disable'],

]:[
 ...names.flatMap((name,t)=>[
   ['birth'+t,name+' growth',0,100,[0,10,8,4][t],'%'],
   ['loss'+t,name+' decay',0,100,[15,10,12,15][t],'%']
 ]),
 ['foothills','Sea-facing foothills',1,40,16,'×','Favours ocean-facing plains 1–4 steps from a range of at least 10 connected mountain hexes.'],
 ['reductions','Breeders per CLAN HALL',0,100,2,'','Set to 0 to disable'],
 ['target','Mean target per 2,500 land hexes',0,200,50,''],
 ['amplitude','Wave amplitude',0,100,20,'%','The target cycles every 14 generations. Set to 0% for a constant target.'],
 ['radius','Density radius',1,74,28,' steps','Distance from each hex, wrapping across edges'],
 ['tolerance','Density tolerance',0,100,10,'%',modelIII?'Heatmap colour range only. Seeds use the target itself.':'New independent blooms require density below the lower limit.'],
 ...(modelIII?[
 ['lifetime','Seed lifetime',1,100,14,' turns','Applies to newly planted seeds.'],
 ['seeds','Seed chance',0,10,.45,'%','Per eligible foothill per round. Other terrain uses the foothill preference below.'],
 ['spread','Patch spread',0,100,12,'%','Each active hex can seed one empty neighbour per turn.'],
 ['decayScale','Post-expiry decay',0,300,100,'%','Multiplier on terrain decay. 100% uses the listed chances.']
 ]:[
 ['sparseBoost','Extra spawning below range',0,300,100,'%','Applies to new blooms and adjacent spread.'],
 ['crowdDecay','Extra decay above range',0,300,100,'%','100% doubles the terrain decay chance.'],
 ['seeds','New bloom chance',0,10,.5,'%','Per empty foothill at zero density. Other sites receive a lower chance.'],
 ['spread','Adjacent bloom chance',0,100,1.5,'%','Per occupied hex at target density. Each success seeds one empty neighbour.'],
 ['response','Density response',0,6,3,'','Scales growth and spread with local and map-wide occupancy. Zero disables scaling.']
 ])

]
specs.push(['hallSpeed','CLAN HALL movement',1,30,modelI?6:10,' pts'],['breederSpeed','Breeder movement',1,30,modelI?8:6,' pts'])
specs.push(['harvestRadius','Max harvest radius',1,74,modelI?15:20,' steps','Breeders outside a reduced radius redeploy from home.'])
for(const id of ['spawn0','birth0','loss0']){
  const index=specs.findIndex(spec=>spec[0]===id)
  if(index>=0)specs.splice(index,1)
}
return specs
}
function parameterStep(id,model){
  if(id.startsWith('spawn'))return .01
  if(id==='seeds' && model==='3')return .05
  return ['seeds','spread'].includes(id) ? .1 : 1
}
const specs=parameterSpecs(model)
for(const [id,title,lo,hi,val,unit,tip] of specs){
  const group=modelI && ['biomassTarget','radius'].includes(id)?'seedControls':id.startsWith('spawn')?'seedControls':/^(birth|loss)/.test(id)?'rates':id==='foothills'?'coast':
    ['reductions','harvestRadius','hallSpeed','breederSpeed'].includes(id)?'reductionControls':patches && ['lifetime','seeds','spread','distanceFactor','biomassGrowth','decayScale','expiredDecay'].includes(id)?'seedControls':'controls'
  if(id.startsWith('spawn')){
    $(group).insertAdjacentHTML('beforeend',`<label class="row">${title}<span><input type="number" min="0" max="100" step="0.01" id="${id}" value="${val}"> %</span></label>`)
    continue
  }
  const increment=parameterStep(id,model)
  $(group).insertAdjacentHTML('beforeend','<label><span class="row">'+title+'<output id="'+id+'Val"></output></span><input type="range" step="'+increment+'" id="'+id+'" min="'+lo+'" max="'+hi+'" value="'+val+'"></label>'+(tip?'<div class="hint">'+tip+'</div>':''))
}
function read(changed){
  const oldRadius=rules.harvestRadius
  rules.migration=$('migration').checked
  rules.depositRing=modelI && $('depositRing').checked
  rules.includeProtected=$('includeProtected').checked
  for(const [id,,lo,hi,,unit] of specs){
    rules[id]=Math.max(lo,Math.min(hi,+$(id).value))
    if($(id+'Val'))$(id+'Val').textContent=rules[id]+unit
  }
  if(!modelI){
    habitat.birth=names.map((_,t)=>t && rules['birth'+t]/100)
    habitat.decay=names.map((_,t)=>t && rules['loss'+t]/100)
    habitat.preference=rules.foothills-1
  }
  if(g){if(rules.harvestRadius<oldRadius)g.trimWorkers(rules.harvestRadius);draw()}
}
for(const [id] of specs){
  $(id).oninput=()=>read(id)
  if(id.startsWith('spawn'))$(id).onchange=()=>{$(id).value=rules[id]}
}
$('migration').onchange=$('depositRing').onchange=$('includeProtected').onchange=()=>read()
$('defaults').onclick=()=>{for(const [id,,,,v] of specs)$(id).value=v;$('migration').checked=$('depositRing').checked=$('includeProtected').checked=false;read()}
const map=$('map'),ctx=map.getContext('2d'),bg=document.createElement('canvas')
bg.width=map.width;bg.height=map.height
const base=bg.getContext('2d'),hex=new Path2D(),dy=Math.sqrt(3)*8
for(let a=0;a<6;a++)hex.lineTo(8.7*Math.sin(a*Math.PI/3),8.7*Math.cos(a*Math.PI/3))
hex.closePath()
const ground=['#143e62','#254a40','#655331','#655e72']
const allowed=names.map((name,t)=>{
  const label=document.createElement('label')
  label.innerHTML='<input type="checkbox" '+(t?'checked':'')+'><span class="swatch" style="background:'+ground[t]+'"></span>'+name
  if(!t)label.firstChild.disabled=true
  $('land').append(label)
  return label.firstChild
})
const xy=Array.from({length:size},(_,i)=>{
  const row=Math.floor(i/N),x=8+16*(i%N)+8*(row%2),y=12+dy*row
  return [x,y]
})
function paintTerrain(){
  const highlight=$('showFoothills').checked
  base.resetTransform()
  base.clearRect(0,0,bg.width,bg.height)
  xy.forEach(([x,y],i)=>{
    base.setTransform(0,1,1,0,y,x)
    base.fillStyle=highlight && habitat.foothill[i]?'#b6af43':ground[habitat.land[i]]
    base.fill(hex)
  })
}
const foothillCount=habitat.foothill.reduce((sum,v)=>sum+v,0)
$('showFoothills').parentElement.append(' ('+(100*foothillCount/size).toFixed(1)+'%)')
$('showFoothills').onchange=()=>{paintTerrain();draw()}
paintTerrain()
function at(i){ctx.setTransform(0,1,1,0,xy[i][1],xy[i][0])}
let until=0
const teamColors=['#ffad61','#61eaff','#ff82bd','#f0f875']
const outlines=new Map()
function harvestOutline(center,radius){
  const cached=outlines.get(center)
  if(cached?.radius===radius)return cached.path
  const path=new Path2D()
  for(let i=0;i<size;i++){
    if(hexDistance(center,i)!==radius)continue
    const [x,y]=xy[i]
    for(let a=0;a<6;a++){
      if(hexDistance(center,neighbors[i][[5,1,3,2,0,4][a]])<=radius)continue
      const u=Math.sin((a+.5)*Math.PI/3),v=Math.cos((a+.5)*Math.PI/3)
      path.moveTo(y+8*v+4.62*u,x+8*u-4.62*v)
      path.lineTo(y+8*v-4.62*u,x+8*u+4.62*v)
    }
  }
  outlines.set(center,{radius,path})
  return path
}
function drawTeams(){
  ctx.resetTransform()
  for(const center of outlines.keys())if(!g.teams.has(center))outlines.delete(center)
  for(const [center,team] of g.teams){
    const color=teamColors[team.id]
    if($('reach').checked){
      ctx.strokeStyle=color;ctx.lineWidth=3
      ctx.stroke(harvestOutline(center,rules.harvestRadius))
    }
    ctx.fillStyle=color;ctx.strokeStyle='#080e16';ctx.lineWidth=3
    for(const i of team.workers){
      const [x,y]=xy[i]
      ctx.beginPath();ctx.arc(y,x,6,0,2*Math.PI);ctx.fill();ctx.stroke()
    }
    const [x,y]=xy[center]
    ctx.beginPath();ctx.arc(y,x,19,0,2*Math.PI);ctx.fill();ctx.stroke()
    ctx.font='bold 28px Segoe UI';ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillStyle='#090e18';ctx.fillText(String(team.id+1),y,x)
  }
}
$('reach').onchange=()=>draw()
function drawEffects(){
  if(!$('effects').checked)return
  if(performance.now()<until){
    ctx.fillStyle='#ff564e';ctx.strokeStyle='#fff1dd';ctx.lineWidth=3
    for(const i of g.hits){at(i);ctx.fill(hex);ctx.stroke(hex)}
  }
}
$('showSeeds').onchange=()=>draw()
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
  if(patches && $('showSeeds').checked){
    ctx.resetTransform()
    for(const i of g.active.keys()){
      const [x,y]=xy[i]
      ctx.beginPath();ctx.arc(y,x,12,0,Math.PI*2)
      ctx.lineWidth=6;ctx.strokeStyle='#111827';ctx.stroke()
      ctx.lineWidth=3;ctx.strokeStyle='white';ctx.stroke()
    }
  }
  drawEffects()
  drawTeams()
  $('points').textContent=g.sources.size+' / 4'
  stats()
}
let g,historyData=[],running,last=0,placing=false
const heat=$('heat').getContext('2d'),pixels=heat.createImageData(N,N)
function harvestCharts(){
  const root=$('harvestCharts')
  const teams=[...g.teams.values()].sort((a,b)=>a.id-b.id)
  const key=teams.map(t=>t.id).join(',')
  if(root.dataset.key!==key){
    root.dataset.key=key
    root.replaceChildren()
    if(!teams.length)root.textContent='Place a CLAN HALL to track its harvest.'
    for(const team of teams){
      const row=document.createElement('div')
      row.innerHTML='<div class="row"><strong>CLAN HALL '+(team.id+1)+'</strong><span></span></div><canvas width="560" height="94"></canvas><footer></footer>'
      row.style.color=teamColors[team.id]
      root.append(row)
    }
  }
  const max=Math.max(1,rules.reductions,...teams.flatMap(t=>t.history))
  teams.forEach((team,i)=>{
    const row=root.children[i],canvas=row.querySelector('canvas'),c=canvas.getContext('2d')
    row.querySelector('span').textContent=(team.history.at(-1)??0)+' this round · '+team.total+' total'
    const waiting=Math.max(0,rules.reductions-team.workers.length)
    row.querySelector('footer').textContent=(team.ratio==null?'':Math.round(team.ratio*100)+'% yield · ')+(team.moved?'Moved · ':'')+'Max radius '+rules.harvestRadius+' · Scale 0–'+max+' units · '+team.workers.length+' deployed'+(waiting?' · '+waiting+' waiting':'')
    c.clearRect(0,0,560,94)
    c.fillStyle=teamColors[team.id]
    team.history.forEach((n,j)=>{
      const height=90*n/max
      c.fillRect((120-team.history.length+j)*560/120,94-height,3.8,height)
    })
  })
}
function biomassDensity(){
  return g.per2500(g.cells.reduce((sum,v,i)=>sum+(v && g.isLand(i) && !g.exempt.has(i)?v:0),0))
}
function recordPopulation(){
  historyData.push(modelI?{count:biomassDensity(),goal:rules.biomassTarget}:
    {count:g.count,goal:g.landCount*densityTarget(g.tick,rules)/2500})
  if(historyData.length>120)historyData.shift()
}
function stats(){
  if(patches)$('seedCount').textContent=g.active.size+' active'
  harvestCharts()
  $('mass').textContent=g.cells.reduce((sum,b)=>sum+b,0).toLocaleString()+' biomass'
  $('reduced').textContent='Harvest last round · '+g.reduced
  const field=g.measure(rules.radius)
  const target=modelI?rules.biomassTarget:densityTarget(g.tick,rules)
  const band=modelI?0:target*rules.tolerance/100
  const actual=modelI?biomassDensity():g.per2500(g.count)
  let mean=0,sumSquares=0,samples=0
  const blue=[84,128,235],green=[92,209,176],orange=[248,157,81]
  for(let i=0;i<size;i++){
    const offset=4*((i%N)*N+Math.floor(i/N))
    pixels.data[offset+3]=255
    if(!g.isLand(i)){
      pixels.data.set([20,40,64],offset)
      continue
    }
    const value=field[i]*2500/g.localLand[i],delta=value-target
    const diff=value-mean
    mean+=diff/++samples
    sumSquares+=diff*(value-mean)
    const rgb=delta < -band?blue:delta>band?orange:green
    const scale=.68+.32*Math.min(1,Math.abs(delta)/Math.max(1,target*.5))
    for(let c=0;c<3;c++)pixels.data[offset+c]=rgb[c]*scale
  }
  heat.putImageData(pixels,0,0)
  $('area').textContent=g.landCount.toLocaleString()+' land hexes'
  $('variation').textContent='Mean '+mean.toFixed(1)+(modelI?' units · SD ':' cells · SD ')+Math.sqrt(sumSquares/Math.max(1,samples)).toFixed(1)
  $('gen').textContent=g.tick.toLocaleString()
  $('pop').textContent=g.count.toLocaleString()
  $('goal').textContent=modelI?(g.per2500(g.count)/25).toFixed(2)+'% occupied': 'Target '+Math.round(target*g.landCount/2500)
  $('wave').textContent=modelI?'Target '+target:'Target '+target.toFixed(1)+' / 2,500'
  $('density').textContent=actual.toFixed(1)+(modelI?' biomass':' / 2,500')
  const c=$('chart').getContext('2d')
  const top=Math.max(1,...historyData.flatMap(p=>[p.goal,p.count]))*1.14,y=n=>162-158*n/top
  c.clearRect(0,0,600,164)
  c.setLineDash([6,4]);c.strokeStyle='#ffcf75';c.lineWidth=2
  c.beginPath()
  historyData.forEach((p,i)=>c.lineTo(600-(historyData.length-1-i)*5,y(p.goal)))
  c.stroke()
  c.setLineDash([]);c.beginPath()
  historyData.forEach((p,i)=>c.lineTo(600-(historyData.length-1-i)*5,y(p.count)))
  c.lineWidth=3;c.strokeStyle='#72ebca';c.stroke()
  c.lineTo(600,164);c.lineTo(600-(historyData.length-1)*5,164)
  const fill=c.createLinearGradient(0,0,0,164)
  fill.addColorStop(0,'#72ebca45');fill.addColorStop(1,'#72ebca00');c.fillStyle=fill;c.fill()
}
function advance(){
  g.step(rules);until=g.hits.length?performance.now()+220:0
  recordPopulation()
}
function run(on){
  if(on)setPlacement(false)
  running=on;$('play').textContent=on?'Ⅱ  Pause':'▶  Play'
  $('status').textContent=on?'● Running':'○ Paused'
}
function setPlacement(on){
  placing=on
  $('place').setAttribute('aria-pressed',String(on))
  $('place').textContent=on?'Done':'Place CLAN HALLS'
  $('help').textContent=on?'Click to add or remove. Keep CLAN HALLS at least 15 hexes apart.':'Gold outlines mark radius 2. Clear keeps CLAN HALLS.'
  document.querySelector('.legend span:last-child').textContent=on?'Click to toggle a CLAN HALL':'150 × 150 · Drag to plant'
}
$('place').onclick=()=>{run(false);setPlacement(!placing)}
function reset(seed,points=g?.sources.keys()){
  g=new Simulation(points,habitat);historyData=[]
  until=0
  recordPopulation()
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
  const origin=habitat.border.has(i)?'Water border':'Generated'
  map.title='('+Math.floor(i/N)+', '+i%N+') '+names[type]+' · Biomass '+g.cells[i]+' · Age '+g.ages[i]+' · '+origin+(habitat.foothill[i]===1?' · Sea-facing foothill':'')
  const seed=patches && g.parents[i]
  if(seed)map.title+=' · Seed #'+seed.id+' ('+Math.floor(seed.origin/N)+', '+seed.origin%N+') · '+(seed.expires===Infinity?'CLAN HALL':seed.expires>g.tick?(seed.expires-g.tick)+' turns left':'Expired')
  map.style.cursor=(!g.fertility(i)||placing&&(!allowed[type].checked||!hallClearance(i,g.sources.keys())))&&!(placing&&g.sources.has(i))?'not-allowed':'crosshair'
}
function paint(e){
  const i=cellAt(e)
  if(i>=0){
    if(placing){
      const type=habitat.land[i]
      if((!allowed[type].checked||!g.fertility(i))&&!g.sources.has(i)){
        $('help').textContent=type===0?'CLAN HALLS require land.':!g.fertility(i)?names[type]+' growth is set to zero.':'Placement disabled on '+names[type]+'.'
        return
      }
      if(!g.sources.has(i) && !hallClearance(i,g.sources.keys())){
        $('help').textContent='CLAN HALLS must be at least 15 hexes apart.'
        return
      }
      g.toggleSource(i)
      setPlacement(true)
    }else if(patches){
      $('help').textContent=g.plant(i,rules)?'Seed planted. White rings mark active seeds.':modelI?'Choose an empty, eligible hex.':'Choose empty, growth-enabled terrain below the density target.'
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
function startModelIDefaults(){
  $('speed').value=24
  for(const [id,,,,value] of specs)$(id).value=value
  for(const id of ['migration','includeProtected','reach','effects','depositRing','showSeeds'])$(id).checked=true
  $('showFoothills').checked=false
  allowed.forEach((box,i)=>box.checked=i!==0)
  setPlacement(false)
  paintTerrain()
  read()
  reset(false,[[102,120],[108,91],[137,103],[19,58]].map(([x,y])=>x*N+y))
}
if(modelI){
  startModelIDefaults()
  $('defaults').onclick=()=>{
    if(g.tick || g.cells.some(Boolean)){
      if(!confirm('Restore Model I defaults and original CLAN HALL positions? Biomass and history will reset.'))return
    }
    startModelIDefaults()
  }
}else{
  read()
  reset(false)
}
requestAnimationFrame(frame)
