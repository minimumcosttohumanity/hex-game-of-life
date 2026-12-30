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
    this.protected=new Set()
    this.exempt=new Set()
    for(const i of points)this.toggleSource(i)
  }

  toggleSource(i){
    if(this.sources.has(i))this.sources.delete(i)
    else if(this.sources.size<4)this.sources.set(i,this.tick)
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
  reduceAroundSources(amount,radius,includeProtected=false){
    this.reduced=0
    this.hits=[]
    if(!amount)return
    for(const center of this.sources.keys()){
      // Breadth-first rings guarantee that no farther cell wins a tie.
      const seen=new Set([center])
      let ring=[center],remaining=amount
      for(let d=0;d<=radius && remaining;d++){
        const candidates=ring.filter(i=>this.cells[i] && (includeProtected || !this.protected.has(i)))
        while(remaining && candidates.length){
          const j=Math.floor(Math.random()*candidates.length),i=candidates[j]
          candidates[j]=candidates[candidates.length-1]
          candidates.pop()
          if(--this.cells[i]===0){
            this.ages[i]=0
            if(!this.exempt.has(i))this.count--
            this.cachedRadius=0
          }
          this.hits.push(i)
          this.reduced++
          remaining--
        }
        if(!remaining || d===radius)break
        const next=[]
        for(const i of ring)for(const j of neighbors[i])if(!seen.has(j)){
          seen.add(j);next.push(j)
        }
        ring=next
      }
    }
  }
  step({target=50,radius=28,tolerance=10,seeds=.5,spread=1.5,response=3,
        reductions=2,reduceRadius=10,includeProtected=false}={}){
    const cells=this.cells,h=this.habitat,local=this.measure(radius)
    const ideal=target*(1+3*radius*(radius+1))/2500
    const low=ideal*(1-tolerance/100)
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
        if(Math.random()<seeds/100*weight*(1-local[i]/ideal)*Math.min(1,correction))next[i]=1
        continue
      }
      const factor=ideal?Math.min(4,correction*Math.exp(response*(ideal-(.55*local[i]+.45*mean))/Math.max(ideal,1))):0
      if(!this.exempt.has(i)){
        const gain=cells[i]<7 && Math.random()<rate*factor
        const loss=!this.protected.has(i) && Math.random()<(h?h.decay[h.land[i]]:.1)
        next[i]=cells[i]+Number(gain)-Number(loss)
      }
      if(rate && Math.random()<spread/100*factor){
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
    this.reduceAroundSources(reductions,reduceRadius,includeProtected)
  }
}





