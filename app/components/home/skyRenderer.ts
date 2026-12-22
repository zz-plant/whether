/**
 * The sky's drawing, in one fragment shader (lib/report/home/skyWeather.ts says what each
 * mark means). Loaded on idle by `livingSky.tsx`, never in the first paint: until it draws,
 * and wherever it cannot, the stylesheet's gradient and motif are the sky.
 *
 * One full-screen triangle, no library. The clouds, frost and strata read a small noise
 * texture baked once here; only the contour lines compute their noise, because a texture's
 * 8-bit steps would show in them as stairs.
 */
import type { SkyWeather } from "../../../lib/report/home/skyWeather";

export type SkyColour = readonly [number, number, number];
export type SkyPalette = { top: SkyColour; base: SkyColour; ink: SkyColour; light: SkyColour; night: boolean };

const VERTEX = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 u_res;uniform float u_t,u_risk,u_pressure,u_kind,u_night,u_seed;
uniform vec3 u_top,u_base,u_ink,u_light;
uniform sampler2D u_noise;
out vec4 o;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h2(vec2 p){float a=h(p);return vec2(a,h(p+a+7.1));}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float t(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture(u_noise,(i+f+.5)/128.).r;}
const mat2 R=mat2(.8,.6,-.6,.8);
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*t(p);p=R*p*2.03+11.7;a*=.5;}return s;}
float ridge(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*(1.-abs(2.*t(p)-1.));p=R*p*2.17+3.1;a*=.5;}return s;}
float relief(vec2 p){return .54*n(p)+.29*n(R*p*2.03+11.7)+.13*n(p*4.1+5.3);}
void main(){
 vec2 uv=gl_FragCoord.xy/u_res;float asp=u_res.x/u_res.y,px=1./u_res.y;
 vec2 p=vec2(uv.x*asp,uv.y),q=p+u_seed;
 bool wide=asp>1.;
 vec3 c=mix(u_base,u_top,smoothstep(0.,mix(1.,.7,u_night),uv.y));
 vec2 sun=vec2((wide?mix(.84,.915,u_night):.80)*asp,mix(.20,.80,u_risk));float r=wide?.10:.062,d=length(p-sun);
 float cover=1.-u_risk;
 vec2 w=q*vec2(1.1,1.9);w+=.55*vec2(fbm(w*.9+u_t*.012),fbm(w*.9+4.2-u_t*.009));
 float cloud=smoothstep(.74-.42*cover,1.02-.34*cover,fbm(w+vec2(u_t*.016,0.))+.08);
 bool storm=u_kind>1.5&&u_kind<2.5;
 float glow=exp(-d*(wide?2.6:3.6))*(.35+.65*u_risk)*(storm?.45:1.);
 c=mix(c,u_light,glow*mix(.75,.26,u_night));
 if(u_night>.5){
  vec2 g=p*46.,id=floor(g),at=h2(id+3.);float big=mix(.05,.14,pow(h(id+1.3),3.));
  float star=step(.985-.16*u_risk,h(id+9.7))*(1.-smoothstep(big*.35,big,length(fract(g)-.2-.6*at)));
  c+=u_ink*star*(.55+.35*sin(u_t*.6+40.*h(id)))*(1.-.9*cloud)*smoothstep(.08,.55,uv.y);
 }
 float soft=(storm?26.:1.5)*px+(1.-u_night)*cover*.02*step(.5,u_kind)*step(u_kind,1.5);
 float disc=1.-smoothstep(r-soft,r+soft,d);
 float crescent=u_night>.5?1.-(1.-smoothstep(r-1.5*px,r+1.5*px,length(p-sun-vec2(-.42,.18)*r))):1.;
 c=mix(c,u_light,disc*crescent*(storm&&u_night<.5?.42:mix(.92,wide?.80:.24,u_night))*(1.-.5*cloud));
 float shade=fbm(w*1.6+vec2(0.,.35)+u_t*.01);
 vec3 cc=u_night>.5?mix(u_top,u_light,.09+.09*shade):storm?mix(u_top,u_light,.05+.30*shade):mix(u_light,u_top,.25+.35*shade);
 c=mix(c,cc,cloud*mix(.62,.72,u_night));
 if(u_kind>2.5){
  float halo=exp(-pow((d-r*2.35)/(r*.10),2.))+.35*exp(-pow((d-r*2.6)/(r*.4),2.));
  c=mix(c,u_light,halo*mix(.55,.22,u_night)*(.4+.6*u_risk));
 }
 float f=relief(q*vec2(.62,.95)+vec2(u_t*.006,4.))+.25*uv.y,v=f*mix(4.,30.,u_pressure),fw=fwidth(v);
 float line=1.-smoothstep(0.,1.2*fw,abs(fract(v)-.5)),major=step(mod(floor(v),5.),.5);
 c=mix(c,u_ink,line*mix(.12,.26,major)*mix(1.,.75,u_night));
 if(u_kind>2.5){
  for(int i=0;i<3;i++){float k=float(i),sc=mix(9.,24.,k*.5);vec2 g=p*sc;
   g.y+=u_t*(.30+.12*k);g.x+=sin(u_t*.2+k*2.)*.4+k*3.3;
   vec2 id=floor(g),at=h2(id+k*17.);float on=step(1.-.42*u_pressure,h(id*1.7+k)),z=mix(.09,.16,h(id+.7))*(1.-.2*k);
   c=mix(c,u_night>.5?u_ink:u_light,on*(1.-smoothstep(z*.25,z,length(fract(g)-.2-.6*at)))*mix(.85,.30,u_night)*(1.-.18*k));}
  vec2 e=min(p,vec2(asp,1.)-p);float edge=min(e.x,e.y*1.15),reach=mix(.04,wide?.22:.13,smoothstep(.6,1.,u_pressure));
  vec2 k=q*7.;k+=1.6*vec2(t(k*.6),t(k*.6+9.));float cr=ridge(k)+.35*ridge(k*3.1);
  float frost=smoothstep(0.,.35,cr*.72-edge/reach*.62);
  c=mix(c,u_night>.5?mix(u_top,u_light,.5):u_light,frost*mix(.72,.30,u_night)*smoothstep(.35,1.05,cr));
 }else if(storm){
  for(int i=0;i<3;i++){float k=float(i);vec2 g=p*vec2(34.+k*16.,2.6+k*.8);
   g.x+=p.y*9.;g.y+=u_t*(1.5+.4*k)+h(vec2(floor(g.x),k))*9.;vec2 id=floor(g),j=fract(g);
   float on=step(1.-.5*cover,h(id+k*5.));
   c=mix(c,u_ink,on*(1.-smoothstep(.02,.12,abs(j.x-.5)))*smoothstep(0.,.5,j.y)*(1.-smoothstep(.6,.95,j.y))*.13);}
 }else if(u_kind<.5&&u_night<.5){
  vec2 z=normalize(p-sun+1e-4);float ray=.5+.5*sin(atan(z.y,z.x)*14.+u_t*.05+2.2*t(z*1.7+9.));
  c=mix(c,u_light,ray*exp(-d*1.7)*.20*u_risk*smoothstep(r,r*2.2,d));
 }else if(u_kind>.5&&u_kind<1.5){
  float strata=fbm(vec2(q.x*.7+u_t*.01,q.y*5.5));
  c=mix(c,u_night>.5?mix(u_top,u_light,.15):u_light,smoothstep(.42,.8,strata)*.42);
 }
 c+=(h(gl_FragCoord.xy)-.5)/170.;
 o=vec4(c,1.);
}`;

const NOISE_SIZE = 128;

/** A tiling field of values, the same on every visit. */
const noiseTexels = () => {
  const texels = new Uint8Array(NOISE_SIZE * NOISE_SIZE);
  let state = 0x2f6e2b1;
  for (let index = 0; index < texels.length; index += 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    texels[index] = state & 255;
  }
  return texels;
};

const compile = (gl: WebGL2RenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
};

export type SkyRenderer = {
  resize: (width: number, height: number) => void;
  paint: (palette: SkyPalette) => void;
  read: (weather: SkyWeather) => void;
  draw: (seconds: number) => void;
  dispose: () => void;
};

/** Null wherever the sky cannot be drawn this way, which leaves the stylesheet's. */
export const createSkyRenderer = (canvas: HTMLCanvasElement): SkyRenderer | null => {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, NOISE_SIZE, NOISE_SIZE, 0, gl.RED, gl.UNSIGNED_BYTE, noiseTexels());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

  const at = (name: string) => gl.getUniformLocation(program, name);
  const time = at("u_t");
  return {
    resize: (width, height) => {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      gl.uniform2f(at("u_res"), width, height);
    },
    paint: (palette) => {
      gl.uniform3f(at("u_top"), ...palette.top);
      gl.uniform3f(at("u_base"), ...palette.base);
      gl.uniform3f(at("u_ink"), ...palette.ink);
      gl.uniform3f(at("u_light"), ...palette.light);
      gl.uniform1f(at("u_night"), palette.night ? 1 : 0);
    },
    read: (weather) => {
      gl.uniform1f(at("u_kind"), weather.kind);
      gl.uniform1f(at("u_risk"), weather.risk);
      gl.uniform1f(at("u_pressure"), weather.pressure);
      gl.uniform1f(at("u_seed"), weather.seed);
    },
    draw: (seconds) => {
      gl.uniform1f(time, seconds);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
};
