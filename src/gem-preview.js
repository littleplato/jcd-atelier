import * as T from 'three'

// Shade reflections at reduced resolution, then sample that image on the
// original meshes. The silhouette, depth test, picking and metals stay sharp.
export function gemPreview(renderer,scene,camera,gemstones) {
  const target=new T.WebGLRenderTarget(1,1)
  const size=new T.Vector2()
  const resolve=new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{reflections:{value:target.texture},size:{value:size}},
    vertexShader:`
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D reflections;
      uniform vec2 size;
      void main(){
        vec4 sampleColor=texture2D(reflections,gl_FragCoord.xy/size);
        // Ignore the clear pixels around the silhouette when interpolating.
        vec3 encoded=sampleColor.rgb/max(sampleColor.a,.001);
        gl_FragColor=vec4(encoded/max(1.-encoded,vec3(.004)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  return function draw(stones){
    renderer.getDrawingBufferSize(size)
    const scale=Math.min(1,320/Math.max(size.x,size.y))
    target.setSize(Math.max(1,Math.round(size.x*scale)),Math.max(1,Math.round(size.y*scale)))
    // Layer 1 is reserved for this pass. Restore scene state even if the
    // renderer fails so a later export cannot pick up the screen texture.
    const mask=camera.layers.mask
    const originals=stones.map(m=>m.material)
    try{
      for(const m of stones)m.layers.enable(1)
      camera.layers.set(1)
      gemstones.preview(true)
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
      renderer.setRenderTarget(null)
      camera.layers.mask=mask
      for(const m of stones)m.material=resolve
      renderer.render(scene,camera)
    }finally{
      renderer.setRenderTarget(null)
      camera.layers.mask=mask
      gemstones.preview(false)
      stones.forEach((m,i)=>{
        m.layers.disable(1)
        m.material=originals[i]
      })
    }
  }
}
