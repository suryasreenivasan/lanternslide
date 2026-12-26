// Light you can see in the air: headlamps, lanterns, the flame on the roof and Rattlejaw's eyes.
// Walks a few steps along each line of sight at a quarter of the picture's size, stopping at whatever is there.
import { THREE, U, LIGHT } from './kit.js';
export const REACH = 95;
export const beamUniforms = () => ({ ...U, dep: { value: null }, iPV: { value: new THREE.Matrix4() }, thick: { value: 1 }, eye: { value: [new THREE.Vector4(), new THREE.Vector4()] }, eyeF: { value: new THREE.Vector3(0, 0, 1) }, from: { value: new THREE.Vector3() } });
/** GLSL for the walk. eye: place and strength of each of Rattlejaw's headlights. */
export const beamShader = steps => `uniform sampler2D dep; uniform mat4 iPV; uniform float thick; uniform vec4 eye[2]; uniform vec3 eyeF,from; ${LIGHT}
  float beam(vec3 p,vec3 o,vec3 f,float w){ vec3 d=p-o; float a=dot(d,f); if(a<.0) return 0.; float r=length(d-f*a)/(a*w+.16); return max(0.,1.-r*r)*max(0.,1.-r)*smoothstep(0.,.9,a)*smoothstep(55.,8.,a)/(1.+a*.10); }
  void main(){ float z=texture2D(dep,u).r; vec4 w=iPV*vec4(vec3(u,z)*2.-1.,1.); vec3 ray=w.xyz/w.w-from; float D=length(ray); ray/=D; D=min(D,${REACH.toFixed(1)});
    vec3 side=normalize(vec3(uCarF.z,0.,-uCarF.x))*.55, o=uCar+vec3(0.,-.06,0.), sum=vec3(0.); float jit=fract(52.9829*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))));
    // light seen end on is far brighter than light seen from behind
    float ph=.22+.5*pow(max(-dot(ray,uCarF),0.),3.), pe=.05+1.5*pow(max(-dot(ray,eyeF),0.),6.);
    for(int i=0;i<${steps};i++){ float t=(float(i)+jit)/${steps}., s=D*t*t, ds=2.*D*t/${steps}.; vec3 p=from+ray*s; float thin=exp(-s*uFogD*1.3)*ds;
      float air=.62+.76*vn(p.xz*.31+vec2(uTime*.22,p.y*.6));
      vec4 m=textureLod(uLight,(p.xz-uBox.xy)*uBox.zw,0.); float dy=p.y-m.g/(m.r+.0001); vec3 c=vec3(1.,.50,.18)*min(m.b,1.2)*exp(-dy*dy*(dy>0.?.42:.11))*.055;
      if(uHead>.01) c+=vec3(.66,.80,1.)*(beam(p,o+side,uCarF,.27)+beam(p,o-side,uCarF,.27))*ph*uHead*.34;
      vec3 e=uFlame.xyz-p; c+=uEmber*uFlame.w*.020/(dot(e,e)+.5);
      if(eye[0].w+eye[1].w>0.) c+=vec3(1.,.76,.36)*(beam(p,eye[0].xyz,eyeF,.20)*eye[0].w+beam(p,eye[1].xyz,eyeF,.20)*eye[1].w)*pe*.42;
      sum+=c*air*thin; }
    gl_FragColor=vec4(1.-exp(-sum*thick),1.); }`;
