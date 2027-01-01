const N=150, size=N*N
const neighbors=Array.from({length:size},(_,i)=>{
  const x=i%N,y=Math.floor(i/N),d=y%2
  return [[-1,0],[1,0],[d-1,-1],[d,-1],[d-1,1],[d,1]]
    .map(([a,b])=>(x+a+N)%N+N*((y+b+N)%N))
})
function forEachHexRow(i,radius,visit){
  const y=Math.floor(i/N),x=i%N
  for(let d=-radius;d<=radius;d++){
    const row=(y+d+N)%N
    const width=2*radius+1-Math.abs(d)
    const start=(N+x+Math.ceil(((y&1)-(row&1)-width+1)/2))%N
    visit(row*N,start,start+width)
  }
}
function landscape(original){
  const land=original.slice(),border=new Set(),queue=[]
  const distance=new Int16Array(size).fill(-1),inland=new Int16Array(size)
  const edgeDepth=i=>Math.min(Math.floor(i/N),i%N,N-1-Math.floor(i/N),N-1-i%N)
  for(let i=0;i<size;i++){
    const edge=edgeDepth(i)
    if(edge<5 || (edge===5 && Math.sin(Math.floor(i/N)*.35+i%N*.48)>0)){
      if(land[i])border.add(i)
      land[i]=0
    }
  }
  // Only edge-connected mountain hexes contribute to the barrier size.
  const seen=new Uint8Array(size)
  for(let i=0;i<size;i++){
    if(land[i]!==3 || seen[i])continue
    const range=[i]
    seen[i]=1
    for(const j of range)for(const k of neighbors[j]){
      if(land[k]!==3 || seen[k])continue
      seen[k]=1
      range.push(k)
    }
    if(range.length<10)continue
    for(const j of range){
      distance[j]=0
      inland[j]=edgeDepth(j)
      queue.push(j)
    }
  }
  // Measure across plains and hills, never water. For tied nearest
  // ranges keep the most inland one. Only plains may be foothills.
  for(const i of queue){
    if(distance[i]===4)continue
    for(const j of neighbors[i]){
      if(land[j]!==1 && land[j]!==2)continue
      if(distance[j]===-1){distance[j]=distance[i]+1;queue.push(j)}
      if(distance[j]===distance[i]+1)inland[j]=Math.max(inland[j],inland[i])
    }
  }
  const foothill=Uint8Array.from(land,(t,i)=>Number(t===1 && distance[i]>0 && edgeDepth(i)<inland[i]))
  // On denser maps keep the closest, most outward-facing sites first.
  const sites=queue.filter(i=>foothill[i])
  const limit=Math.floor(size*.1)
  if(sites.length>limit){
    sites.sort((a,b)=>distance[a]-distance[b] || (inland[b]-edgeDepth(b))-(inland[a]-edgeDepth(a)))
    for(const i of sites.slice(limit))foothill[i]=0
  }
  return {land,border,foothill,birth:[0,.10,.08,.04],decay:[.15,.1,.12,.15],preference:15}
}
// Offset rows have half-step horizontal coordinates. Both periods are even.
function hexDistance(a,b){
  const ay=Math.floor(a/N),by=Math.floor(b/N)
  const x=Math.abs(a%N-b%N+((ay&1)-(by&1))/2)
  const y=Math.abs(ay-by),dy=Math.min(y,N-y)
  return Math.max(dy,Math.min(x,N-x)+dy/2)
}
const hallSpacing=15
function hallClearance(site,halls,ignore=-1){
  for(const other of halls)if(other!==ignore && hexDistance(site,other)<hallSpacing)return false
  return true
}
// Visit free land in movement-cost order. New workers start off-board
// at home, so they can enter a free neighbour even when home is busy.
function routes(start,land,visit,limit=Infinity,canEnter=null){
  if(land && !land[start])return
  const buckets=[[start]],parent=new Map([[start,start]])
  for(let cost=0;cost<buckets.length && cost<=limit;cost++){
    const ring=buckets[cost]
    if(!ring)continue
    if(visit(ring,cost,parent))return
    if(cost===limit)continue
    for(const i of ring)for(const j of neighbors[i]){
      if(parent.has(j) || (canEnter && !canEnter(j)))continue
      const entry=land?land[j]:1
      if(!entry)continue
      const total=cost+entry
      if(total>limit)continue
      parent.set(j,i)
      if(!buckets[total])buckets[total]=[]
      buckets[total].push(j)
    }
  }
}

// Assign distinct sites reachable this turn. Move a prior assignment to
// its next-best choice when that frees a constrained worker's only target.
function matchSites(workers){
  const owner=new Map()
  function assign(worker,seen){
    for(const site of worker.choices)if(!owner.has(site)){
      owner.set(site,worker)
      return true
    }
    for(const site of worker.choices){
      if(seen.has(site))continue
      seen.add(site)
      if(assign(owner.get(site),seen)){
        owner.set(site,worker)
        return true
      }
    }
    return false
  }
  for(const worker of workers)assign(worker,new Set())
  return owner
}
function densityTarget(generation,{target=50,amplitude=20}={}){
  const phase=2*Math.PI*(generation%14)/14
  return target*(1+amplitude/100*Math.sin(phase))
}
class Garden {
  constructor(points=[],habitat=null){
    this.habitat=habitat
    this.landCount=habitat?habitat.land.reduce((n,t)=>n+Number(t!==0),0):size
    this.localLand=new Int32Array(size)
    this.cells=new Uint8Array(size)
    this.ages=new Uint32Array(size)
    this.tick=0
    this.count=0
    this.reduced=0
    this.hits=[]
    this.local=new Int32Array(size)
    this.cachedRadius=0
    this.sources=new Map()
    this.teams=new Map()
    this.protected=new Set()
    this.exempt=new Set()
    for(const i of points)this.toggleSource(i)
  }

  toggleSource(i){
    if(!this.isLand(i))return
    if(this.sources.has(i))this.sources.delete(i)
    else if(this.sources.size<4 && hallClearance(i,this.sources.keys()))this.sources.set(i,this.tick)
    if(!this.sources.has(i))this.teams.delete(i)
    else {
      const id=[0,1,2,3].find(n=>![...this.teams.values()].some(t=>t.id===n))
      this.teams.set(i,{id,workers:[],radius:null,history:[],total:0})
    }
    this.refreshZones()
  }
  refreshZones(){
    this.protected.clear()
    this.exempt.clear()
    for(const center of this.sources.keys()){
      this.exempt.add(center)
      for(const j of neighbors[center]){
        this.exempt.add(j)
        this.protected.add(j)
        for(const k of neighbors[j])this.protected.add(k)
      }
    }
    this.count=0
    this.cells.forEach((v,j)=>{if(v && !this.exempt.has(j))this.count++})
    this.cachedRadius=0
  }
  isLand(i){return this.habitat?.land[i]!==0}
  per2500(total){return this.landCount?total*2500/this.landCount:0}
  fertility(i){
    if(!this.isLand(i))return 0
    const h=this.habitat
    return h?h.birth[h.land[i]]:.12
  }
  plant(i){
    if(i<0 || this.cells[i] || !this.fertility(i))return
    this.cells[i]=1
    if(!this.exempt.has(i))this.count++
    this.cachedRadius=0
  }
  densityWeight(i){return 1}
  // Terrain is fixed for the run. Cache the exact land area for every
  // wrapped window, counting water with the same geometry as biomass.
  measureLand(radius){
    if(this.landRadius===radius)return
    const field=this.localLand
    field.fill(0)
    for(let i=0;i<size;i++)if(!this.isLand(i)){
      forEachHexRow(i,radius,(base,start,end)=>{
        field[base+start]++
        if(end>N)field[base]++
        if(end!==N)field[base+end%N]--
      })
    }
    const area=1+3*radius*(radius+1)
    for(let row=0;row<size;row+=N){
      let water=0
      for(let i=row;i<row+N;i++){
        water+=field[i]
        field[i]=area-water
      }
    }
    this.landRadius=radius
  }
  measure(radius){
    this.measureLand(radius)
    if(this.cachedRadius===radius)return this.local
    // Each counted cell contributes to every centre within hex distance r.
    // Mark wrapped row intervals, then take one prefix sum per row.
    const field=this.local
    field.fill(0)
    for(let i=0;i<size;i++){
      if(!this.cells[i] || this.exempt.has(i) || !this.isLand(i))continue
      const weight=this.densityWeight(i)
      forEachHexRow(i,radius,(base,start,end)=>{
        field[base+start]+=weight
        if(end>N)field[base]+=weight
        if(end!==N)field[base+end%N]-=weight
      })
    }
    for(let row=0;row<size;row+=N){
      for(let j=row+1;j<row+N;j++)field[j]+=field[j-1]
    }
    this.cachedRadius=radius
    return field
  }
  trimWorkers(radius){
    for(const [center,team] of this.teams){
      team.workers=team.workers.filter(i=>hexDistance(center,i)<=radius)
    }
  }
  reduceAroundSources(amount,includeProtected=false,harvestRadius=20,movementBudget=6){
    if(this.lastRadius>harvestRadius)this.trimWorkers(harvestRadius)
    this.lastRadius=harvestRadius
    this.reduced=0
    this.hits=[]
    // Occupancy restricts destinations only. Workers may pass through each other.
    const occupied=new Set()
    for(const team of this.teams.values()){
      if(team.workers.length>amount)team.workers.length=amount
      for(const pos of team.workers)occupied.add(pos)
    }
    const land=this.habitat?.land,workers=[]
    const eligible=i=>this.cells[i] && (includeProtected || !this.protected.has(i))
    for(const [center,team] of this.teams){
      team.radius=null
      team.collected=0
      // The radius limits targets, not the land routes between them.
      const sites=new Set()
      if(amount)forEachHexRow(center,harvestRadius,(base,start,end)=>{
        for(let x=start;x<end;x++){
          const i=base+x%N
          if(eligible(i))sites.add(i)
        }
      })
      for(let w=0;w<amount;w++){
        const fresh=w>=team.workers.length,start=fresh?center:team.workers[w]
        const returning=hexDistance(start,center)>harvestRadius
        const choices=[]
        routes(start,land,ring=>{
          for(const i of ring)if(sites.has(i)){
            choices.push(i)
          }
        },movementBudget)
        workers.push({team,center,w,start,fresh,choices,returning,sites})
      }
    }
    // Give every incumbent on biomass its own site first. Matching can
    // hand it off only when that worker has another reachable harvest.
    const priority=w=>!w.fresh && eligible(w.start)?0:w.fresh?2:1
    workers.sort((a,b)=>priority(a)-priority(b))
    const owner=matchSites(workers),reserved=new Set()
    for(const [site,worker] of owner){
      worker.target=site
      if(!worker.fresh)occupied.delete(worker.start)
    }
    // Lock in this round's matched harvests before planning longer trips.
    workers.sort((a,b)=>Number(b.target!=null)-Number(a.target!=null))
    for(const worker of workers){
      const {team,center,start,fresh,w,returning,sites}=worker
      if(!fresh && worker.target==null)occupied.delete(start)
      let target=worker.target??null,pos=target
      const open=[]
      let returnStop=null
      const pursue=target===null && [...sites].some(i=>!reserved.has(i))
      if(target===null)routes(start,land,(ring,cost,parent)=>{
        for(const i of ring){
          if(occupied.has(i) || hexDistance(i,center)>harvestRadius)continue
          if(cost<=movementBudget)open.push(i)
          const harvest=sites.has(i) && !reserved.has(i)
          if(!harvest && (!returning || returnStop!==null))continue
          // Walk the cheapest path back to the farthest legal stop.
          // If it is occupied, stop earlier or try another destination.
          let stop=i,spent=cost
          while(stop!==start && (spent>movementBudget || occupied.has(stop))){
            spent-=land?land[stop]:1
            stop=parent.get(stop)
          }
          if(occupied.has(stop) || (stop===start && i!==start))continue
          if(!harvest){
            returnStop=stop
            if(!pursue)return true
            continue
          }
          target=i
          pos=stop
          return true
        }
      },pursue || returning ? Infinity : movementBudget)
      if(pos===null && returning)pos=returnStop??start
      if(pos===null){
        // Spread idle workers to cover different patches for future blooms.
        // Keep a lone worker at home when there is nothing to pursue.
        if(!open.length)continue
        pos=open[0]
        if(occupied.size){
          let best=-1
          for(const i of open){
            let spacing=4
            for(const other of occupied){
              spacing=Math.min(spacing,hexDistance(i,other))
              if(spacing<=best)break
            }
            if(spacing>best){best=spacing;pos=i}
            if(best===4)break
          }
        }
      }else if(target!==null)reserved.add(target)
      occupied.add(pos)
      if(fresh)team.workers.push(pos)
      else team.workers[w]=pos
      if(pos!==target)continue
      if(--this.cells[pos]===0){
        this.ages[pos]=0
        if(!this.exempt.has(pos))this.count--
        this.cachedRadius=0
      }
      team.radius=Math.max(team.radius??0,hexDistance(center,pos))
      this.hits.push(pos)
      team.collected++
    }
    for(const team of this.teams.values()){
      const collected=team.collected
      team.total+=collected
      team.history.push(collected)
      if(team.history.length>120)team.history.shift()
      this.reduced+=collected
    }
  }
  // Search the connected land component. Rank locations by remaining
  // harvestable biomass per land hex within six steps, breaking ties by cost.
  migrationStep(center,budget,includeProtected){
    const land=this.habitat?.land
    const cost=new Int32Array(size).fill(-1),order=[]
    let path
    const others=[...this.sources.keys()].filter(i=>i!==center)
    routes(center,land,(ring,d,parent)=>{
      path=parent
      for(const i of ring){cost[i]=d;order.push(i)}
    },Infinity,i=>hallClearance(i,others))
    if(!path)return center
    const mass=new Int32Array(size)
    for(const i of order){
      if(!this.cells[i] || (!includeProtected && this.protected.has(i)))continue
      forEachHexRow(i,6,(base,start,end)=>{
        for(let x=start;x<end;x++)mass[base+x%N]+=this.cells[i]
      })
    }
    if(!this.migrationArea){
      const radius=this.landRadius
      this.measureLand(6)
      this.migrationArea=this.localLand.slice()
      if(radius)this.measureLand(radius)
    }
    let best=center
    for(const i of order){
      if(this.sources.has(i) || !this.fertility(i))continue
      if(mass[i]*this.migrationArea[best]>mass[best]*this.migrationArea[i])best=i
    }
    while(best!==center && (cost[best]>budget || this.sources.has(best) || !this.fertility(best))){
      best=path.get(best)
    }
    return best
  }
  moveSource(from,to){
    if(!this.isLand(to) || !hallClearance(to,this.sources.keys(),from))return false
    const team=this.teams.get(from),born=this.sources.get(from)
    this.teams.delete(from)
    this.sources.delete(from)
    this.teams.set(to,team)
    this.sources.set(to,born)
    this.refreshZones()
    return true
  }
  migrateHalls({migration=false,hallSpeed=10,reductions=2,includeProtected=false}){
    for(const [center,team] of [...this.teams]){
      team.ratio=reductions?team.collected/reductions:null
      team.moved=false
      if(!migration || !reductions || team.ratio>=.75 || !hallSpeed)continue
      const destination=this.migrationStep(center,hallSpeed,includeProtected)
      if(destination===center)continue
      team.moved=this.moveSource(center,destination)
    }
  }
  step({target=50,amplitude=20,radius=28,tolerance=10,seeds=.5,spread=1.5,response=3,
        sparseBoost=100,crowdDecay=100,reductions=2,includeProtected=false,harvestRadius=20,...movement}={}){
    const cells=this.cells,h=this.habitat,local=this.measure(radius)
    const targetRate=densityTarget(this.tick+1,{target,amplitude})/2500
    const meanRate=this.landCount?this.count/this.landCount:0
    const correction=targetRate?Math.exp(-response*6*(meanRate/targetRate-1)):0
    const next=cells.slice()
    // Read only the previous generation for all density and neighbour decisions.
    for(let i=0;i<size;i++){
      if(!this.isLand(i))continue
      const ideal=targetRate*this.localLand[i],mean=meanRate*this.localLand[i]
      const low=ideal*(1-tolerance/100),high=ideal*(1+tolerance/100)
      const rate=this.fertility(i)
      if(!cells[i]){
        if(!rate || this.exempt.has(i) || local[i]>=low)continue
        const weight=h && !h.foothill[i]?1/(1+h.preference):1
        if(Math.random()<seeds/100*(1+sparseBoost/100)*weight*(1-local[i]/ideal)*Math.min(1,correction))next[i]=1
        continue
      }
      const factor=ideal?Math.min(4,correction*Math.exp(response*(ideal-(.55*local[i]+.45*mean))/Math.max(ideal,1))):0
      if(!this.exempt.has(i)){
        const gain=cells[i]<7 && Math.random()<rate*factor
        const pressure=local[i]>high?1+crowdDecay/100:1
        const loss=!this.protected.has(i) && Math.random()<pressure*(h?h.decay[h.land[i]]:.1)
        next[i]=cells[i]+Number(gain)-Number(loss)
      }
      if(rate && Math.random()<spread/100*factor*(local[i]<low?1+sparseBoost/100:1)){
        const open=neighbors[i].filter(j=>!cells[j] && !this.exempt.has(j) && this.fertility(j))
        if(open.length)next[open[Math.floor(Math.random()*open.length)]]=1
      }
    }
    this.finishRound(next,reductions,includeProtected,harvestRadius,movement)
  }
  pulseSources(next){
    for(const [center,start] of this.sources){
      if(start===this.tick){
        if(this.fertility(center))next[center]=Math.max(1,next[center])
      }else for(const i of [center,...neighbors[center]]){
        if(this.fertility(i))next[i]=Math.min(7,next[i]+1)
      }
    }
  }
  finishRound(next,reductions,includeProtected,harvestRadius,movement={}){
    const cells=this.cells
    this.pulseSources(next)
    this.count=0
    for(let i=0;i<size;i++){
      if(!this.isLand(i))next[i]=0
      this.ages[i]=next[i]?(cells[i]?this.ages[i]+1:1):0
      if(next[i] && !this.exempt.has(i))this.count++
    }
    this.cells=next
    this.tick++
    this.cachedRadius=0
    this.reduceAroundSources(reductions,includeProtected,harvestRadius,movement.breederSpeed)
    this.migrateHalls({...movement,reductions,includeProtected})
  }
}





