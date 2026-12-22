// Surface coordinates stay fixed to the skirt panels while normals respond to the solver.
const iris = `
float u=atan(vLoom.x,vLoom.y)/6.28318530718;
float v=vLoom.z;
float f=clamp(1.-abs(n9.z),0.,1.);
float sheen=smoothstep(.04,.7,v);
float petal=sin(u*37.699+v*3.1+n9.x*3.4+1.6*n9.y);
vec3 rainbow=mix(vec3(.08,.64,1.),vec3(.72,.32,.82),petal*.5+.5);
vec3 base=mix(vec3(.017,.01,.058),vec3(.075,.056,.35),smoothstep(.02,.52,v));
base=mix(base,vec3(.31,.25,.82),smoothstep(.34,.91,v));
base=mix(base,vec3(.74,.53,.94),smoothstep(.86,1.,v)*.65);
base=mix(base,rainbow,.23*sheen);
float silk=pow(clamp(abs(dot(n9.xz,normalize(vec2(-.28,.9)))),0.,1.),19.);
float shine=pow(clamp(abs(dot(n9.xz,normalize(vec2(.68,.84)))),0.,1.),56.);
lit9=base*(.42+.54*key9+.27*sheen)+
  (.18+.4*sheen)*(rainbow*(.5*silk+.7*shine+.46*f)+vec3(.72,.85,1.)*pow(f,4.))+
  hl9*vec3(.27,.31,.4);
if(!gl_FrontFacing)lit9*=vec3(.39,.39,.57);
float a=abs(sin(3.14159265*(23.*u+3.43*v)));
float b=abs(sin(3.14159265*(23.*u-3.43*v)));
float d=min(a,b);
float w=clamp(fwidth(d),.009,.85);
float lead=(1.-smoothstep(.0,.035+.55*w,d))*min(1.,.14/w)*smoothstep(.53,.89,v);
float glint=(1.-smoothstep(.0,.22,max(a,b)))*smoothstep(.56,.97,v);
float rim=smoothstep(.995-max(.001,fwidth(v)),.997,v);
lit9=mix(lit9,vec3(.79,1.,1.22),clamp(max(rim,lead*.52)+glint*.55,0.,1.));`;
const drape = `
  vec3 q17=transformed-a17Hip;
  float low17=smoothstep(.02,.21,.35-q17.y);
  if(low17>0.){
    float j17=clamp((.131-q17.y)*30.,0.,11.999);
    int i17=int(j17);
    float rear17=mix(a17Rear[i17],a17Rear[i17+1],fract(j17));
    // Include the back bow and the upper part of the skirt below the waist.
    float bow17=.184-.41*abs(.13-q17.y);
    float bound17=max(rear17+.01,bow17);
    float side17=1.-smoothstep(.072,.295,abs(q17.x));
    float limit17=-.05-(bound17-.05)*side17;
    transformed.z-=low17*max(0.,q17.z-limit17);
  }
  for(int h17=0;h17<6;h17++){
    vec3 a17=a17A[h17],ab17=a17B[h17]-a17;
    float t17=clamp(dot(transformed.xy-a17.xy,ab17.xy)/max(dot(ab17.xy,ab17.xy),.000001),0.,1.);
    vec3 ctr17=a17+ab17*t17;
    float d17=distance(ctr17.xy,transformed.xy);
    float r17=a17Radius[h17];
    float z17=ctr17.z-r17-.009+.33*min(d17*d17/r17,r17);
    float w17=1.-smoothstep(.79*r17,1.48*r17,d17);
    transformed.z-=w17*max(0.,transformed.z-z17);
  }`;
export function textile(shader, id, rear, dress) {
  if (rear) {
    Object.assign(shader.uniforms, dress.uniforms);
    shader.vertexShader =
      'uniform vec3 a17Hip,a17A[6],a17B[6];uniform float a17Radius[6];uniform float a17Rear[13];\n' +
      shader.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + drape);
  }
  if (id === 6) {
    shader.vertexShader =
      'attribute vec3 loom; varying vec3 vLoom;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLoom=loom;');
    shader.fragmentShader =
      'varying vec3 vLoom;\n' +
      shader.fragmentShader.replace('outgoingLight=lit9;', iris + '\n outgoingLight=lit9;');
  }
  if (id === 7)
    shader.fragmentShader = shader.fragmentShader.replace(
      'outgoingLight=lit9;',
      `
    float hue17=.5+.5*sin(n9.x*4.8+n9.y*2.);
    vec3 tint17=mix(vec3(.17,.68,1.),vec3(.96,.47,.94),hue17);
    lit9=mix(lit9,tint17,.46)*(.74+.3*key9)+vec3(.6,.9,1.)*(.53*edge9+.62*hl9);
    outgoingLight=lit9;`,
    );
}
