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
const movementBudget=6,homeRadius=20
// Visit free land in movement-cost order. New workers start off-board
// at home, so they can enter a free neighbour even when home is busy.
function routes(start,center,land,visit,limit=Infinity){
  if(land && !land[start])return
  const buckets=[[start]],parent=new Map([[start,start]])
  for(let cost=0;cost<buckets.length && cost<=limit;cost++){
    const ring=buckets[cost]
    if(!ring)continue
    if(visit(ring,cost,parent))return
    if(cost===limit)continue
    for(const i of ring)for(const j of neighbors[i]){
      if(parent.has(j) || hexDistance(center,j)>homeRadius)continue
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
    if(this.sources.has(i))this.sources.delete(i)
    else if(this.sources.size<4)this.sources.set(i,this.tick)
    if(!this.sources.has(i))this.teams.delete(i)
    else {
      const id=[0,1,2,3].find(n=>![...this.teams.values()].some(t=>t.id===n))
      this.teams.set(i,{id,workers:[],radius:null,history:[],total:0})
    }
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
  fertility(i){
    const h=this.habitat
    return h?h.birth[h.land[i]]:.12
  }
  plant(i){
    if(i<0 || this.cells[i] || !this.fertility(i))return
    this.cells[i]=1
    if(!this.exempt.has(i))this.count++
    this.cachedRadius=0
  }
  measure(radius){
    if(this.cachedRadius===radius)return this.local
    // Each counted cell contributes to every centre within hex distance r.
    // Mark wrapped row intervals, then take one prefix sum per row.
    const field=this.local
    field.fill(0)
    for(let i=0;i<size;i++){
      if(!this.cells[i] || this.exempt.has(i))continue
      forEachHexRow(i,radius,(base,start,end)=>{
        field[base+start]++
        if(end>N)field[base]++
        if(end!==N)field[base+end%N]--
      })
    }
    for(let row=0;row<size;row+=N){
      for(let j=row+1;j<row+N;j++)field[j]+=field[j-1]
    }
    this.cachedRadius=radius
    return field
  }
  reduceAroundSources(amount,includeProtected=false){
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
      for(let w=0;w<amount;w++){
        const fresh=w>=team.workers.length,start=fresh?center:team.workers[w]
        const choices=[]
        routes(start,center,land,ring=>{
          for(const i of ring)if(eligible(i)){
            choices.push(i)
          }
        },movementBudget)
        workers.push({team,center,w,start,fresh,choices})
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
      const {team,center,start,fresh,w}=worker
      if(!fresh && worker.target==null)occupied.delete(start)
      let target=worker.target??null,pos=target
      const open=[]
      if(target===null)routes(start,center,land,(ring,cost,parent)=>{
        for(const i of ring){
          if(occupied.has(i))continue
          if(cost<=movementBudget)open.push(i)
          if(!eligible(i) || reserved.has(i))continue
          // Walk the cheapest path back to the farthest legal stop.
          // If it is occupied, stop earlier or try another destination.
          let stop=i,spent=cost
          while(stop!==start && (spent>movementBudget || occupied.has(stop))){
            spent-=land?land[stop]:1
            stop=parent.get(stop)
          }
          if(occupied.has(stop) || (stop===start && i!==start))continue
          target=i
          pos=stop
          return true
        }
      })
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
      }else reserved.add(target)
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
  step({target=50,amplitude=20,radius=28,tolerance=10,seeds=.5,spread=1.5,response=3,
        sparseBoost=100,crowdDecay=100,reductions=2,includeProtected=false}={}){
    const cells=this.cells,h=this.habitat,local=this.measure(radius)
    const ideal=densityTarget(this.tick+1,{target,amplitude})*(1+3*radius*(radius+1))/2500
    const low=ideal*(1-tolerance/100)
    const high=ideal*(1+tolerance/100)
    const mean=this.count*(1+3*radius*(radius+1))/size
    // Soft feedback limits map-wide drift without a hard birth quota.
    const correction=ideal?Math.exp(-response*6*(mean/ideal-1)):0
    const next=cells.slice()
    // Read only the previous generation for all density and neighbour decisions.
    for(let i=0;i<size;i++){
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
    this.finishRound(next,reductions,includeProtected)
  }
  finishRound(next,reductions,includeProtected){
    const cells=this.cells
    for(const [center,start] of this.sources){
      if(start===this.tick){
        if(this.fertility(center))next[center]=Math.max(1,next[center])
      }else for(const i of [center,...neighbors[center]]){
        if(this.fertility(i))next[i]=Math.min(7,next[i]+1)
      }
    }
    this.count=0
    for(let i=0;i<size;i++){
      this.ages[i]=next[i]?(cells[i]?this.ages[i]+1:1):0
      if(next[i] && !this.exempt.has(i))this.count++
    }
    this.cells=next
    this.tick++
    this.cachedRadius=0
    this.reduceAroundSources(reductions,includeProtected)
  }
}





