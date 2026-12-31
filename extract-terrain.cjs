// Generate synthetic terrain using only aggregate proportions from the archive.
// The smoothing scales were calibrated against same-terrain frequencies at
// distances 1, 4 and 8 in the turn-130 scan. No original positions are copied.
const fs=require('node:fs')
const archive=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
const known=Object.values(Object.assign({},...archive.snapshots.map(s=>s.hexes)))
if(!known.length)throw Error('Missing terrain samples')
const totals=[0,0,0,0]
for(const {terrain} of known){
  if(![0,1,2,3].includes(terrain))throw Error('Unknown terrain')
  totals[terrain]++
}
const n=150,size=n*n
const adj=Array.from({length:size},(_,i)=>{
  const x=i%n,y=Math.floor(i/n),d=y%2
  return [[-1,0],[1,0],[d-1,-1],[d,-1],[d-1,1],[d,1]]
    .map(([a,b])=>(x+a+n)%n+n*((y+b+n)%n))
})
let seed=2027
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
// Diffuse independent noise across the six wrapped neighbours.
function field(passes){
  let a=Float64Array.from({length:size},()=>rand()-.5)
  let b=new Float64Array(size)
  for(let k=0;k<passes;k++){
    for(let i=0;i<size;i++){
      let sum=a[i]*2
      for(const j of adj[i])sum+=a[j]
      b[i]=sum/8
    }
    const tmp=a;a=b;b=tmp
  }
  const sd=Math.sqrt(a.reduce((s,v)=>s+v*v,0)/size)
  return a.map(v=>v/sd)
}
function generate(counts){
  // Water cuts across the elevation field. Rank dry land separately,
  // then concentrate rocky peaks inside the highland regions.
  const water=field(25),mass=field(65),rock=field(3),detail=field(1)
  const height=mass.map((v,i)=>v+.52*rock[i]+.42*detail[i])
  const order=Array.from(height.keys()).sort((a,b)=>water[b]-water[a])
  const dry=order.slice(counts[0]).sort((a,b)=>height[b]-height[a])
  const ridges=field(2)
  const high=dry.splice(0,counts[2]+counts[3])
  high.sort((a,b)=>height[b]+1.6*ridges[b]-height[a]-1.6*ridges[a])
  dry.unshift(...high)
  const map=new Uint8Array(size)
  dry.forEach((i,k)=>map[i]=k<counts[3]?3:k<counts[3]+counts[2]?2:1)
  return map
}
const counts=totals.map(v=>Math.round(v*size/known.length))
counts[1]+=size-counts.reduce((a,b)=>a+b)
const terrain=generate(counts)
console.log({totals,counts})
fs.writeFileSync('terrain.js','// Synthetic terrain. Column-major, odd columns shifted down.\nconst terrain=Uint8Array.from("'+terrain.join('')+'",Number)\n')
