// Hexbloom's offline TOML profile uses bare keys, decimal numbers,
// booleans and a single-line array of [column, row] coordinate pairs.
function settingsFlags(version){
  return ['migration','includeProtected','reach','effects','showFoothills',
    ...(version==='1'?['depositRing']:[]),...(version==='2'?[]:['showSeeds'])]
}
function settingsText(){
  const lines=['# Hexbloom settings. Percentages use 0 to 100.','version = 1','model = '+model,
    'speed = '+$('speed').value,'','[rules]']
  for(const [id,title] of specs){
    lines.push(id+' = '+rules[id]+' # '+title)
  }
  lines.push('','[options]')
  for(const id of settingsFlags(model))lines.push(id+' = '+$(id).checked)
  lines.push('','[placement]')
  for(let t=1;t<names.length;t++)lines.push(names[t].toLowerCase()+' = '+allowed[t].checked)
  const coords=Array.from(g.sources.keys(),i=>[Math.floor(i/N),i%N])
  lines.push('spawners = '+JSON.stringify(coords)+' # [column, row], zero-based','')
  return lines.join('\n')
}

function parseSettings(text){
  const values=new Map(),sections=new Set()
  let section=''
  for(const [lineNo,raw] of text.split(/\r?\n/).entries()){
    const line=raw.split('#')[0].trim()
    if(!line)continue
    const header=/^\[(rules|options|placement)\]$/.exec(line)
    if(header){
      section=header[1]+'.'
      if(sections.has(section))throw Error('Duplicate section '+line)
      sections.add(section)
      continue
    }
    const match=/^([A-Za-z0-9_-]+)\s*=\s*(.+)$/.exec(line)
    if(!match)throw Error('Invalid setting on line '+(lineNo+1))
    const key=section+match[1],literal=match[2]
    if(values.has(key))throw Error('Duplicate setting '+key)
    if(key==='placement.spawners'){
      try{values.set(key,JSON.parse(literal))}
      catch{throw Error('Use [[column, row], …] for CLAN HALLS.')}
    }else{
      if(!/^(?:true|false|[+-]?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)$/.test(literal))
        throw Error('Invalid value for '+key)
      values.set(key,literal==='true'?true:literal==='false'?false:Number(literal))
    }
  }
  function take(key){
    if(!values.has(key))throw Error('Missing setting '+key)
    const value=values.get(key)
    values.delete(key)
    return value
  }
  function flag(key){
    const value=take(key)
    if(typeof value!=='boolean')throw Error(key+' must be true or false.')
    return value
  }
  if(take('version')!==1)throw Error('Expected Hexbloom settings version 1.')
  const id=String(take('model')),speed=take('speed')
  if(!['1','2','3'].includes(id))throw Error('Model must be 1, 2 or 3.')
  if(![1,3,6,12,24].includes(speed))throw Error('Unsupported simulation speed.')
  const params={},options={},placement=[]
  for(const [key,title,lo,hi,initial] of parameterSpecs(id)){
    if(['hallSpeed','breederSpeed'].includes(key) && !values.has('rules.'+key)){
      params[key]=initial
      continue
    }
    const v=take('rules.'+key),step=parameterStep(key,id)
    if(!Number.isFinite(v)||v<lo||v>hi||Math.abs(v/step-Math.round(v/step))>1e-7)
      throw Error(title+' must be '+lo+'–'+hi+' in steps of '+step+'.')
    params[key]=v
  }
  for(const key of settingsFlags(id))options[key]=key==='migration' && !values.has('options.migration')?false:flag('options.'+key)
  for(let t=1;t<names.length;t++)placement[t]=flag('placement.'+names[t].toLowerCase())
  const coords=take('placement.spawners')
  if(!Array.isArray(coords)||coords.length>4)throw Error('Expected up to four CLAN HALLS.')
  const points=coords.map(pair=>{
    if(!Array.isArray(pair)||pair.length!==2||!pair.every(n=>Number.isInteger(n)&&n>=0&&n<N))
      throw Error('CLAN HALL coordinates must be integers from 0 to 149.')
    const i=pair[0]*N+pair[1]
    if(!habitat.land[i])throw Error('CLAN HALL at '+pair.join(', ')+' is on water.')
    return i
  })
  if(new Set(points).size!==points.length)throw Error('Duplicate CLAN HALL location.')
  if(points.some((i,n)=>!hallClearance(i,points.slice(0,n))))throw Error('CLAN HALLS must be at least 15 hexes apart.')
  if(values.size)throw Error('Unknown setting '+values.keys().next().value)
  return {id,speed,params,options,placement,points}
}

function fileStatus(message,error=false){
  $('shareLink').hidden=true
  const status=$('fileStatus')
  status.hidden=false
  status.style.color=error?'#ff978f':'var(--mint)'
  status.textContent=message
}
function setupLink(){
  const text=settingsText().replace(/ *#.*$/gm,'').replace(/ = /g,'=').replace(/\n+/g,'\n').trim()
  parseSettings(text)
  const url=new URL(location.protocol==='file:'
    ? 'https://minimumcosttohumanity.github.io/hex-game-of-life/'
    : location.pathname,location.href)
  url.searchParams.set('model',model)
  url.hash='settings='+encodeURIComponent(text)
  return url.href
}
$('shareSetup').onclick=async()=>{
  let link
  try{link=setupLink()}
  catch(error){fileStatus(error.message,true);return}
  try{
    await navigator.clipboard.writeText(link)
    fileStatus('Link copied. Opens this setup paused at generation 0.')
  }catch{
    fileStatus('Copy the link below to share this setup at generation 0.')
    const field=$('shareLink')
    field.value=link
    field.hidden=false
    field.focus()
    field.select()
  }
}
$('shareLink').onclick=e=>e.target.select()
function applySettings(data){
  run(false)
  setPlacement(false)
  $('speed').value=data.speed
  for(const [id,value] of Object.entries(data.params))$(id).value=value
  for(const [id,value] of Object.entries(data.options))$(id).checked=value
  data.placement.forEach((v,i)=>allowed[i].checked=v)
  paintTerrain()
  read()
  reset(false,data.points)
  fileStatus('Settings loaded. Press Play to start the new run.')
}
$('saveSettings').onclick=()=>{
  try{
    const text=settingsText()
    parseSettings(text)
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([text],{type:'application/toml'}))
    link.download='hexbloom-model-'+model+'.toml'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    fileStatus('Download requested for '+link.download)
  }catch(error){fileStatus(error.message,true)}
}
$('loadSettings').onclick=()=>$('settingsFile').click()
$('settingsFile').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  try{
    if(file.size>65536)throw Error('Settings files must be under 64 KiB.')
    const text=await file.text()
    const data=parseSettings(text)
    if(g.tick || g.count || g.sources.size){
      if(!confirm('Load settings and replace the current run? Biomass and chart history will reset.'))return
    }
    if(data.id===model)applySettings(data)
    else{
      // The dashboard builds model-specific controls on page load. A fragment
      // works for local files without requiring cookies or persistent storage.
      location.href=location.pathname.split('/').pop()+'?model='+data.id+'#settings='+encodeURIComponent(text)
    }
  }catch(error){fileStatus(error.message,true)}
}
if(location.hash.startsWith('#settings=')){
  try{
    const data=parseSettings(decodeURIComponent(location.hash.slice(10)))
    if(data.id!==model)throw Error('Settings model mismatch.')
    history.replaceState(null,'',location.href.split('#')[0])
    applySettings(data)
  }catch(error){fileStatus(error.message,true)}
}
