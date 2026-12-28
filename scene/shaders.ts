export const vertex = `
varying vec2 v;
uniform float uvScale;
void main(){v=(vec2(uv.x,1.-uv.y)-.5)*uvScale+.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
export const common = `
varying vec2 v;
uniform float skyTop, aspect, radius, crown, mobile, veil, light, rim;
const vec3 night=vec3(.001,.016,.018);
const vec3 aqua=vec3(0.,1.,.88);
float sq(float a){return a*a;}
float bell(float a){return exp(-a*a);}
float grain(){return (fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))))-.5)/255.;}
vec2 arch(){
 return vec2((v.x-.5)*aspect,v.y-crown-radius)/radius;
}
float distanceToArch(vec2 p){return length(vec2(p.x,min(0.,p.y)))-1.;}
`;
// Signed distances are measured in doorway radii.
export const entrance = `
void main(){
 vec2 p=arch();
 float d=distanceToArch(p);
 float h=(v.y-crown)/(mix(.84,.90,mobile)-crown);
 float edge=exp(-abs(d)*14.);
 float floorLight=pow(clamp(h,0.,1.),4.);
 float intensity=.70+.23*sq(1.-abs(d))+.21*bell(h/.18)+.25*smoothstep(.39,.86,h);
 vec3 door=aqua*intensity+vec3(0.,.005,.017);
 door=mix(door,vec3(.77,1.,.97),floorLight);
 door=mix(door,vec3(.67,1.,.95),edge);
 door+=.31*bell(d/.011);
 vec3 wall=night+aqua*(.103*exp(-max(d,0.)*1.8)+.21*floorLight*exp(-max(d,0.)*2.)+.39*edge);
 wall+=vec3(.7,1.,1.)*bell(d/.009);
 float inside=1.-smoothstep(-.003,.003,d);
 gl_FragColor=vec4(mix(wall,door,inside)+grain(),mix(1.,veil,inside));
}`;
export const ring = `
void main(){
 vec2 p=arch();
 float d=distanceToArch(p);
 float w=max(.005,fwidth(d)*.8);
 float power=.055+.98*bell((p.y+1.)/.30)+.76* smoothstep(-.2,.7,p.y);
 power*=1.18-.24*rim;
 float line=bell(d/w)*(1.19-.045*rim);
 vec3 col=aqua*power*(line+.16*exp(-abs(d)*18.));
 col+=vec3(.38,.3,.32)*line*power*bell(p.x/.5);
 gl_FragColor=vec4(col,1.);
}`;
export const dune = `
void main(){
 float x=v.x,y=v.y;
 float slope=smoothstep(.42,1.22,x);
 float desktop=.849-.347*slope-.012*bell((x-.28)/.09)+.007*bell((x-.47)/.10);
 float phone=.903-.107*smoothstep(.49,1.07,x)-.006*bell((x-.19)/.11)+.004*bell((x-.42)/.13);
 float d=y-mix(desktop,phone,mobile);
 float scale=mix(1.,1.65,mobile);
 float b=d*scale;
 float glow=bell((x-.455)/.232)+.33*bell((x-.836)/.106);
 float ridge=(.87*glow+.034)*exp(-abs(b)*25.);
 float sweep=b-.113+.011*smoothstep(.36,.78,x);
 float band=exp(-abs(sweep)*15.)*(1.-smoothstep(-.01,.008,sweep))*bell((x-.625)/.13);
 float shade=1.-.74*(1.-mobile)*bell((x-.76)/.088)*smoothstep(.0,.065,b);
 vec3 col=night+aqua*(ridge+.41*band+.08*bell(b/.14))*shade;
 col+=vec3(.55,.31,.37)*bell((x-.46)/.15)*exp(-abs(b)*92.);
 float alpha=smoothstep(-.001,.001,b);
 vec3 air=aqua*(.25*glow+.04)*exp(min(0.,b)*26.);
 gl_FragColor=vec4(mix(air,col,alpha)+grain(),alpha);
}`;
export const horizon = `
void main(){
 vec3 mist=vec3(.13,.91,.83)+vec3(.45,.09,.17)*smoothstep(.18,.82,length(v-.5));
 if(light>=1.){gl_FragColor=vec4(mist+grain(),1.);return;}
 float x=(v.x-.5)*2.;
 float y=(v.y-mix(.487,.604,mobile))*mix(1.16,2.17,mobile);
 float d=y-.41*x*x;
 float spread=bell(x/.60);
 float cap=exp(-pow(abs(x)/.52,4.));
 float falloff=exp(-abs(d)*4.95);
 float haze=exp(-abs(d)*10.)*.24+.65*exp(-abs(d)*47.);
 vec3 col=night+aqua*(haze*cap+.052*bell(y/.39)*bell(x/.78));
 col+=aqua*mix(.065,.16,mobile)*bell(x/.55)*exp(-abs(v.y-skyTop)*36.);
 float rings=0.;
 if(y>0. && y<.55 && abs(x)<.94){
 // Nested ellipses, increasingly compressed toward the summit.
 for(int i=0;i<14;i++){
 float t=float(i)/mix(13.,10.,mobile);
 if(t>1.) break;
 float r=.31+.60*pow(t,1.45);
 float cy=.058+.227*pow(t,1.38);
 float ry=.09+.133*t*t;
 float dist=(length(vec2(x/r,(y-cy)/ry))-1.)*ry;
 rings+=mix(.022,.048,mobile)*bell(dist/.0018)+mix(.018,.005,mobile)*exp(-abs(dist)*50.)*(1.-smoothstep(-.001,.001,dist));
 }
 }
 vec3 pool=night+aqua*(1.06*spread*falloff+.052*bell(x/.81)*bell(y/.37));
 pool+=vec3(.91,.16,.23)*cap*exp(-abs(d)*24.);
 float silhouette=smoothstep(-.002,.002,d);
 col=mix(col,pool,silhouette*cap);
 col+=aqua*(rings+.68*exp(-abs(y)*4.)*bell(x/.74))*(1.-cap)*smoothstep(.04,.17,y)*(1.-smoothstep(.37,.55,y));
 col+=aqua*rings*cap*silhouette;
 col+=vec3(.93,1.,1.)*bell(d/.00165)*cap;
 col=mix(col,mist,light);
 gl_FragColor=vec4(col+grain(),1.);
}`;
