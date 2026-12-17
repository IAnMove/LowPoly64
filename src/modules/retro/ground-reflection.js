import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

// This plane lives on the stage. Its geometry, material and target never
// belong to a user mesh. Reflector supplies the mirrored view and clips
// everything below the plane, including the bottom of a partially sunk hull.
const surface={
  name:'RetrovisorWater',
  uniforms:{
    color:{value:null},textureMatrix:{value:null},tDiffuse:{value:null},
    water:{value:1},opacity:{value:0},fade:{value:new T.Vector2(100,300)},
    phase:{value:0},rain:{value:0},
  },
  vertexShader:`
    uniform mat4 textureMatrix;
    varying vec4 projected;
    varying vec3 point;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main(){
      projected=textureMatrix*vec4(position,1.0);
      vec4 p=modelMatrix*vec4(position,1.0);
      point=p.xyz;
      gl_Position=projectionMatrix*viewMatrix*p;
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader:`
    uniform sampler2D tDiffuse;
    uniform vec2 fade;
    uniform float water,opacity,phase,rain;
    varying vec4 projected;
    varying vec3 point;
    #include <logdepthbuf_pars_fragment>

    float noise2(vec2 xy){
      vec3 p=fract(vec3(xy.xyx)*vec3(.1031,.103,.0973));
      p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z);
    }
    void main(){
      #include <logdepthbuf_fragment>
      if(opacity<.001||projected.w<=.0)discard;
      vec3 eye=cameraPosition-point;
      float distanceToEye=length(eye);
      float haze=1.0-smoothstep(fade.x,fade.y,distanceToEye);
      vec2 uv=projected.xy/projected.w;
      // A broken waterline in metres, independent of resolution. Anchor the
      // brush strokes in the plane so they don't follow the viewer's gaze.
      vec2 p=point.xz;
      float streak=noise2(floor(p*vec2(2.4,19.0))+phase);
      float wave=sin(p.x*3.2+p.y*7.0+phase)+.6*sin(p.y*18.0-p.x*1.3);
      float height=.43*wave+(streak-.5)*1.48;
      vec2 offset=vec2(.0046*height,.014*height+.006*sin(32.0*p.y));
      // Local rings disturb only the reflected view. Anchor every drop
      // to the floor, fade to the ordinary reflection beyond the subject.
      float droplet=0.0;
      if(rain>.5 && distanceToEye<24.0){
        vec2 wet=p*1.35+phase;
        vec2 id=floor(wet);
        float k=noise2(id);
        vec2 center=vec2(k,noise2(id+9.54))*.55+.225;
        vec2 xy=fract(wet)-center;
        float radius=length(xy);
        float edge=abs(radius-(.062+.129*noise2(id-3.1)));
        float fadeOut=1.0-smoothstep(7.5,24.0,distanceToEye);
        float glint=.56+.44*smoothstep(-.05,.07,xy.x*sin(39.0*k)+xy.y*cos(39.0*k));
        droplet=(1.0-smoothstep(.002,.021,edge))*step(.54,k)*glint*fadeOut;
        offset+=droplet*xy*.057;
      }
      // Reduce displacement at the edge instead of fading the whole
      // reflection there. A screen-space vignette would follow the camera.
      float border=min(min(uv.x,uv.y),min(1.0-uv.x,1.0-uv.y));
      uv+=offset*(.24+.76*water)*smoothstep(.0,.027,border);
      vec3 reflected=texture2D(tDiffuse,uv).rgb;
      float blur=mix(.013,.005,water);
      reflected=.56*reflected+.22*(texture2D(tDiffuse,uv+vec2(.0,blur)).rgb+
                                  texture2D(tDiffuse,uv-vec2(.0,blur)).rgb);
      float angle=1.0-clamp(eye.y/distanceToEye,0.0,1.0);
      float fresnel=.26+.74*angle*angle;
      float a=opacity*fresnel*haze*(.86+.24*streak);
      reflected+=droplet*vec3(.15,.21,.23);
      gl_FragColor=vec4(reflected*vec3(.89,.97,1.0),min(.9,a+droplet*.125*haze));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

function changedView(objects){
  const view=new T.Matrix4(),projection=new T.Matrix4();
  const previous=new WeakMap();
  let stamp=-Infinity,count=-1;
  return camera=>{
    const now=performance.now();
    let changed=!camera.matrixWorld.equals(view)||!camera.projectionMatrix.equals(projection)||now-stamp>650;
    let visible=0;
    objects.traverseVisible(o=>{
      if(!o.isMesh)return;
      visible++;
      let before=previous.get(o);
      if(!before){
        before=o.matrixWorld.clone();previous.set(o,before);changed=true;
      }else if(!o.matrixWorld.equals(before)){
        before.copy(o.matrixWorld);changed=true;
      }
    });
    if(!changed&&visible===count)return false;
    count=visible;stamp=now;
    view.copy(camera.matrixWorld);projection.copy(camera.projectionMatrix);
    return true;
  };
}

export function groundReflection(root,settings,renderer,objects){
  const {world,fog}=settings;
  if(!renderer?.isWebGLRenderer||!world?.sheen||world.reflect===false||world.sheltered)return;
  const water=world.sheen>.9;
  if(!water&&world.weather!=='rain')return;
  let terrain;
  objects.traverse(m=>{if(!terrain&&m.isMesh&&m.userData.isTerrain)terrain=m;});
  if(!terrain)return;
  const geo=terrain.geometry;
  if(!geo.boundingBox)geo.computeBoundingBox();
  const size=geo.boundingBox.getSize(new T.Vector3());
  if(size.x<.01||size.z<.01||size.y>.005)return;
  const center=geo.boundingBox.getCenter(new T.Vector3());
  const local=new T.Matrix4().makeRotationX(-Math.PI/2);
  center.y+=.001;
  local.setPosition(center);
  const surfaceGeo=new T.PlaneGeometry(size.x,size.z);
  const gleam=new Reflector(surfaceGeo,{textureWidth:384,textureHeight:320,shader:surface,multisample:0});
  gleam.name='Reflejo del entorno';
  gleam.frustumCulled=gleam.matrixAutoUpdate=gleam.matrixWorldAutoUpdate=false;
  gleam.renderOrder=-2;
  gleam.raycast=()=>{};
  const target=gleam.getRenderTarget();
  target.texture.type=T.UnsignedByteType;
  const {material}=gleam;
  material.transparent=true;
  material.depthWrite=false;
  material.polygonOffset=true;
  material.polygonOffsetUnits=material.polygonOffsetFactor=-1;
  const {uniforms}=material;
  uniforms.water.value=water?1:0;
  uniforms.rain.value=world.weather==='rain'?1:0;
  uniforms.phase.value=(world.seed%4001)*.011;
  if(fog)uniforms.fade.value.fromArray(fog);
  const refresh=changedView(objects);
  const reflect=gleam.onBeforeRender;
  let first=true;
  gleam.onBeforeRender=(renderer,scene,camera)=>{
    uniforms.opacity.value=0;
    if(!camera.isPerspectiveCamera||camera===gleam.camera||scene.overrideMaterial||renderer.xr.isPresenting)return;
    for(let o=terrain;;o=o.parent){
      if(!o?.visible)return;
      if(o===objects)break;
    }
    const e=terrain.matrixWorld.elements;
    if(Math.abs(e[4])+Math.abs(e[6])>.0001||e[5]<=0||terrain.matrixWorld.determinant()<=0)return;
    gleam.matrixWorld.multiplyMatrices(terrain.matrixWorld,local);
    if(camera.matrixWorld.elements[13]-gleam.matrixWorld.elements[13]<.025)return;
    if(refresh(camera)||first){
      const current=renderer.getRenderTarget(),xr=renderer.xr.enabled;
      const shadows=renderer.shadowMap.autoUpdate;
      terrain.visible=false;
      try{
        reflect.call(gleam,renderer,scene,camera);
        first=false;
      }finally{
        terrain.visible=true;
        gleam.visible=true;
        renderer.xr.enabled=xr;
        renderer.shadowMap.autoUpdate=shadows;
        if(renderer.getRenderTarget()!==current)renderer.setRenderTarget(current);
      }
    }
    uniforms.opacity.value=water?.72:.39;
  };
  root.add(gleam);
  return ()=>{
    gleam.removeFromParent();
    gleam.dispose();
    surfaceGeo.dispose();
  };
}
