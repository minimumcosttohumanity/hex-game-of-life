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
    if(land[i]>=2){distance[i]=0;inland[i]=edge;queue.push(i)}
  }
  // Flood out over plains. For tied nearest ridges keep the most inland one.
  for(const i of queue){
    if(distance[i]===4)continue
    for(const j of neighbors[i]){
      if(land[j]!==1)continue
      if(distance[j]===-1){distance[j]=distance[i]+1;queue.push(j)}
      if(distance[j]===distance[i]+1)inland[j]=Math.max(inland[j],inland[i])
    }
  }
  const foothill=Uint8Array.from(land,(t,i)=>Number(t===1 && distance[i]>0 && edgeDepth(i)<inland[i]))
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
function harvestRoute(start,center,land,eligible){
  if(land && !land[start])return null
  // Dijkstra buckets by total entry cost. All entrances to a given hex
  // cost the same, so its first discovery gives a cheapest route.
  const buckets=[[start]],parent=new Map([[start,start]])
  for(let cost=0;cost<buckets.length;cost++){
    const ring=buckets[cost]
    if(!ring)continue
    const sites=ring.filter(eligible)
    if(sites.length){
      const target=sites[Math.floor(Math.random()*sites.length)]
      let pos=target
      while(cost>movementBudget){
        cost-=land?land[pos]:1
        pos=parent.get(pos)
      }
      return {target,pos}
    }
    for(const i of ring)for(const j of neighbors[i]){
      if(parent.has(j) || hexDistance(center,j)>homeRadius)continue
      // Terrain IDs match the movement costs. Zero is impassable water.
      const entry=land?land[j]:1
      if(!entry)continue
      parent.set(j,i)
      const total=cost+entry
      if(!buckets[total])buckets[total]=[]
      buckets[total].push(j)
    }
  }
  return null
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
    for(const [center,team] of this.teams){
      const reserved=new Set()
      team.radius=null
      let collected=0
      while(team.workers.length<amount)team.workers.push(center)
      team.workers.length=amount
      for(let w=0;w<amount;w++){
        const route=harvestRoute(team.workers[w],center,this.habitat?.land,
          i=>this.cells[i] && !reserved.has(i) && (includeProtected || !this.protected.has(i)))
        if(!route)break
        const {target,pos}=route
        reserved.add(target)
        team.workers[w]=pos
        if(pos!==target)continue
        if(--this.cells[pos]===0){
          this.ages[pos]=0
          if(!this.exempt.has(pos))this.count--
          this.cachedRadius=0
        }
        team.radius=Math.max(team.radius??0,hexDistance(center,pos))
        this.hits.push(pos)
        collected++
      }
      team.total+=collected
      team.history.push(collected)
      if(team.history.length>120)team.history.shift()
      this.reduced+=collected
    }
  }
  step({target=50,radius=28,tolerance=10,seeds=.5,spread=1.5,response=3,
        sparseBoost=100,crowdDecay=100,reductions=2,includeProtected=false}={}){
    const cells=this.cells,h=this.habitat,local=this.measure(radius)
    const ideal=target*(1+3*radius*(radius+1))/2500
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





