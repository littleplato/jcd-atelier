// Decorative empty-state line drawing. No viewport geometry is used.
export function illustration(svg) {
  let markup=''
  function path(points,color,width=1,opacity=1,fill='none',dash=''){
    markup+='<polyline points="'+points.map(p=>p.join(',')).join(' ')+'" fill="'+fill+'" stroke="'+color+'" stroke-width="'+width+'" opacity="'+opacity+'" stroke-dasharray="'+dash+'"/>'
  }
  const gold='#f5d399',white='#ffedc8'
  for(const x of [51,175,299]) path([[x,16],[x,212]],gold,.65,.42,'none','4 5')
  for(const y of [42,91,191]) path([[14,y],[336,y]],gold,.65,.42,'none','4 5')
  for(const x of [51,299])for(const y of [42,191]){
    path([[x-5,y],[x+5,y]],gold,1,.65)
    path([[x,y-5],[x,y+5]],gold,1,.65)
  }
  const ring=(r,h,phase)=>Array.from({length:17},(_,i)=>{
    const a=2*Math.PI*i/16+phase
    return [175+r*Math.cos(a),h+r*.255*Math.sin(a)]
  })
  const a=ring(70,43,.15),b=ring(99,64,.15+Math.PI/16),c=ring(124,88,.15),d=ring(124,94,.15),e=ring(84,127,.15+Math.PI/16)
  const tip=[175,199]
  for(let i=8;i<24;i++){
    const j=i%16,k=(j+15)%16,front=i>=16
    for(const [m,points] of [
      [0,[a[j],b[j],a[j+1],a[j]]],[1,[b[k],a[j],c[j],b[k]]],[2,[c[j],b[j],c[j+1],c[j]]],
      [3,[d[j],e[j],tip,e[k],d[j]]],[4,[d[j],d[j+1],e[j],d[j]]]
    ]) path(points,front?gold:'#d5b277',front?1:.75,front?.83:.3,front&&((j+m)%3===0)?'#e5bb7210':'none')
    path([c[j],d[j]],white,.9,.72)
  }
  path(a,white,1.3);path(c,white,1.25);path(d,gold)
  for(const p of [tip,c[0],c[8],a[11],a[14],b[6]]) markup+='<circle cx="'+p[0]+'" cy="'+p[1]+'" r="2" fill="'+white+'"/>'
  svg.innerHTML=markup
}

export function axes(svg,camera){
  const v=camera.matrixWorldInverse.elements
  const p=[[0,1,'X','#f18b81','Right'],[2,-1,'Y','#89c69a','Back'],[1,1,'Z','#80b6f6','Top']]
    .map(([i,k,label,color,view])=>({x:45+29*k*v[4*i],y:45-29*k*v[4*i+1],z:k*v[4*i+2],color,label,view}))
    .sort((a,b)=>a.z-b.z)
  svg.innerHTML=p.map(({x,y,color})=>`<path d="M${90-x} ${90-y}L${x} ${y}" stroke="${color}" stroke-width="1.3"/><circle cx="${90-x}" cy="${90-y}" r="3" fill="${color}"/>`).join('')+
    p.map(({x,y,color,label,view})=>`<g data-view="${view}"><circle cx="${x}" cy="${y}" r="9" fill="${color}"/><text x="${x}" y="${y+4}" text-anchor="middle">${label}</text></g>`).join('')
}
