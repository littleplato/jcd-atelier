import * as T from 'three'
import {fitFacets,previewFacets} from './facets.js'

// Art-directed absorption per stone depth, spectral spread and light return.
// Onyx stays on the opaque, polished material path.
export const optics={
  Diamond:  [[.986,.993,1], .034,1.22],
  Emerald:  [[.085,.78,.42],.009,.86],
  Ruby:     [[.89,.103,.20],.015,.97],
  Sapphire: [[.17,.35,.92],.015,1.02],
  Amethyst: [[.65,.24,.89],.008,.79],
  Topaz:    [[.23,.81,.95],.011,.92]
}

const vertexShader=`
uniform vec3 origin;
uniform float depth;
varying vec3 surface;
varying vec3 eye;
varying vec3 outward;
void main(){
  surface=(position-origin)/depth;
  eye=isOrthographic?surface+1000.*vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z):(cameraPosition-origin)/depth;
  outward=normal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`

const fragmentShader=`
uniform vec4 planes[73];
uniform vec3 transmittance;
uniform float eta, spread, gain, brilliance;
uniform vec2 rotation;
uniform bool supersample;
uniform bool preview;
uniform sampler2D studioMap;
varying vec3 surface;
varying vec3 eye;
varying vec3 outward;

vec3 lightAt(vec3 p,vec3 d){
  // Finite light tent: translate the reflected direction by the distance
  // from the stone's centre so highlights can traverse a planar table.
  vec3 q=normalize(d+.11*p);
  q.xz=mat2(rotation.x,rotation.y,-rotation.y,rotation.x)*q.xz;
  vec2 uv=vec2(atan(q.z,q.x)*.15915494+.5,asin(clamp(q.y,-1.,1.))*.31830989+.5);
  vec3 light=texture2D(studioMap,uv).rgb;
  float opening=smoothstep(.945,.996,dot(d,normalize(eye-p)));
  return mix(light,vec3(.04,.053,.08),opening*.9);
}

float fresnel(float ci,float ct,float ratio){
  vec2 a=vec2(ci*ratio,ci);
  vec2 b=vec2(ct,ct*ratio);
  vec2 f=(a-b)/max(a+b,vec2(.0001));
  return .5*dot(f,f);
}

// Intersect half-spaces. The camera ray uses the near intersection.
// Rays travelling inside the stone only need the far intersection.
vec3 traceGem(vec3 p){
  vec3 view=normalize(eye-p);
  vec3 n=normalize(outward);
  if(dot(n,view)<0.)n=-n;
  float nearT=-100., farT=100.;
  vec3 entry=n;
  for(int i=0;i<73;i++){
    vec4 h=planes[i];
    float den=dot(h.xyz,-view);
    float t=(h.w-dot(h.xyz,p))/(abs(den)<.000001?.000001:den);
    if(den<-.000001 && t>nearT){nearT=t;entry=h.xyz;}
    if(den>.000001)farT=min(farT,t);
  }
  if(nearT>=farT || nearT< -4. || nearT>4.){
    return lightAt(p,reflect(-view,n))*.25+transmittance*.25;
  }
  p-=nearT*view;
  n=entry;
  vec3 ray=refract(-view,n,1./eta);
  float reflection=fresnel(max(dot(view,n),0.),max(dot(-ray,n),0.),1./eta);
  vec3 gloss=lightAt(p,reflect(-view,n));
  vec3 color=gloss*reflection*mix(.30,1.,smoothstep(.3,4.,gloss.g));
  vec3 energy=vec3(1.-reflection);
  for(int pass=0;pass<8;pass++){
    vec3 face=vec3(0.);
    float distanceToFace=100.;
    for(int i=0;i<73;i++){
      vec4 h=planes[i];
      float den=dot(ray,h.xyz);
      if(den>.00001){
        float t=(h.w-dot(p,h.xyz))/den;
        if(t>.000001 && t<distanceToFace){distanceToFace=t;face=h.xyz;}
      }
    }
    if(distanceToFace>50.)break;
    p+=ray*distanceToFace;
    energy*=pow(transmittance,vec3(.78*distanceToFace));
    vec3 exitRay=refract(ray,-face,eta);
    if(dot(exitRay,exitRay)>.5){
      float f=fresnel(dot(ray,face),dot(exitRay,face),eta);
      vec3 r=refract(ray,-face,eta-spread*.45);
      vec3 b=refract(ray,-face,eta+spread*.55);
      vec3 outgoing=lightAt(p,exitRay);
      outgoing.r=lightAt(p,r).r;
      if(dot(b,b)>.5)outgoing.b=lightAt(p,b).b;
      // Light beyond the girdle is partially shaded by the setting.
      float seat=smoothstep(-.5,.4,dot(exitRay,planes[0].xyz));
      color+=energy*(1.-f)*outgoing*mix(.55,1.3,seat);
      energy*=f;
    }
    if(max(energy.r,max(energy.g,energy.b))<.009)break;
    ray=reflect(ray,face);
    p+=ray*.00002;
  }
  // Diffused fill keeps unlit facets legible without lifting the bright ones.
  return color+energy*.035+.069*pow(transmittance,vec3(2.));
}

void main(){
  vec3 result=vec3(0.);
  vec3 dx=dFdx(surface),dy=dFdy(surface);
  vec3 a=.375*dx+.125*dy, b=.375*dy-.125*dx;
  int count=supersample?4:1;
  for(int i=0;i<count;i++){
    vec3 offset=i<2?a:b;
    if(i==1 || i==3)offset=-offset;
    result+=traceGem(supersample?surface+offset:surface);
  }
  result/=float(count);
  result=mix(transmittance*.27,result*gain,min(1.,brilliance));
  result*=1.+2.*max(0.,brilliance-1.);
  // Store bounded radiance in the preview's portable RGBA8 buffer.
  if(preview){
    gl_FragColor=vec4(result/(1.+result),1.);
    return;
  }
  gl_FragColor=vec4(result,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

// Reuse the studio light tent while retaining its sharp, unfiltered cards.
// One material per eligible source grid, shared program and lighting uniforms.
export function opticsStudio(studioMap) {
  const lighting={
    studioMap:{value:studioMap},
    rotation:{value:new T.Vector2(Math.cos(.5),Math.sin(.5))},
    brilliance:{value:1},supersample:{value:false},preview:{value:false}
  }
  const fitted=new Map()
  function get(s,ior){
    const settings=optics[s.finish]
    if(!settings||lighting.brilliance.value===0)return null
    if(!fitted.has(s.id)){
      const shell=s.id===-1?previewFacets():fitFacets(s)
      const material=shell && new T.ShaderMaterial({
        vertexShader,fragmentShader,side:T.DoubleSide,
        uniforms:{
          ...lighting,
          planes:{value:shell.planes},origin:{value:shell.origin},depth:{value:shell.depth},
          transmittance:{value:new T.Vector3()},eta:{value:ior},spread:{value:0},gain:{value:1}
        }
      })
      fitted.set(s.id,material)
    }
    const mat=fitted.get(s.id)
    if(mat&&mat.name!==s.finish){
      mat.name=s.finish
      mat.uniforms.transmittance.value.fromArray(settings[0])
      mat.uniforms.eta.value=ior
      mat.uniforms.spread.value=settings[1]
      mat.uniforms.gain.value=settings[2]
      mat.uniformsNeedUpdate=true
    }
    return mat
  }
  return {
    get,
    rotate(angle){lighting.rotation.value.set(Math.cos(angle),Math.sin(angle))},
    supersample(value){lighting.supersample.value=value},
    preview(value){lighting.preview.value=value},
    strength(value){lighting.brilliance.value=value},
    clear(){for(const mat of fitted.values())mat?.dispose();fitted.clear()}
  }
}
