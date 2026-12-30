// Run with Node and a TartarusTools viewer archive path. Export only terrain.
const fs=require('node:fs')
const archive=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
const known=Object.assign({},...archive.snapshots.map(s=>s.hexes))
const n=150, map=new Int8Array(n*n).fill(-1)
for(const {x,y,terrain} of Object.values(known)){
  if(![0,1,2,3].includes(terrain))throw Error('Unknown terrain')
  map[x*n+y]=terrain
}
// Keep the first synthetic region fixed. Refill the original scan footprint
// using only synthetic tiles as examples, with a second deterministic seed.
const footprint=Array.from(map.keys()).filter(i=>map[i]>=0)
fill(map,130)
for(const i of footprint)map[i]=-1
fill(map,2027)
fs.writeFileSync('terrain.js','// Synthetic terrain. Column-major, odd columns shifted down.\nconst terrain=Uint8Array.from("'+map.join('')+'",Number)\n')

function fill(map,seed){
  const source=new Int32Array(n*n).fill(-1)
  const sampleMap=map.slice(),samples=Array.from(map.keys()).filter(i=>map[i]>=0)
  for(const i of samples)source[i]=i
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  // Transfer an axial offset to another odd-column coordinate.
  function shift(i,dx,dy){
    const x=Math.floor(i/n)
    return ((x+dx+n)%n)*n+(i%n+dy+Math.floor(((x&1)+dx)/2)+n)%n
  }
  const offsets=[]
  for(let r=1;r<=3;r++)for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){
    if(Math.max(Math.abs(a),Math.abs(b),Math.abs(a+b))===r)offsets.push([a,b,r])
  }
  const totals=[0,0,0,0],counts=[0,0,0,0]
  for(const i of samples)totals[map[i]]++
  const pending=new Set(),queue=[]
  function enqueue(i){
    if(map[i]<0&&!pending.has(i)){pending.add(i);queue.push(i)}
  }
  for(const i of samples)for(const [a,b] of offsets.slice(0,6))enqueue(shift(i,a,b))
  while(queue.length){
    const j=Math.floor(rand()*queue.length),i=queue[j]
    queue[j]=queue.at(-1);queue.pop()
    const context=[],candidates=[]
    for(const [a,b,r] of offsets){
      const k=shift(i,a,b)
      if(map[k]>=0){
        context.push([a,b,map[k],1/(r*r)])
        if(r===1)candidates.push(shift(source[k],-a,-b))
      }else if(r===1)enqueue(k)
    }
    for(let m=0;m<36;m++)candidates.push(samples[Math.floor(rand()*samples.length)])
    let best=-Infinity
    for(const c of candidates){
      const v=sampleMap[c]
      if(v<0)continue
      let score=rand()*.5+Math.max(-4,Math.min(4,((pending.size-queue.length)*totals[v]/samples.length-counts[v])*.1))
      for(const [a,b,val,w] of context){
        const u=sampleMap[shift(c,a,b)]
        score+=w*(u<0?-.4:u===val?1:-.35*Math.abs(u-val))
      }
      if(score>best){best=score;source[i]=c;map[i]=v}
    }
    counts[map[i]]++
  }
  if(map.includes(-1))throw Error('Incomplete map')
  console.log({totals,counts})
}
