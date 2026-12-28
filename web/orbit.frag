#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D paths;
uniform vec2 size;
uniform float extent, pitch, yaw, clockTime, limit;
out vec4 colour;
const float PI=3.14159265;

float hash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}

float stars(vec2 p,float density){
    vec2 cell=floor(p);
    float id=hash(cell);
    vec2 d=fract(p)-.12-.76*vec2(hash(cell+4.),hash(cell-17.));
    return step(1.-density,id)*exp(-dot(d,d)*135.)*(.2+.8*hash(cell-31.));
}
vec3 sky(vec3 d){
    d.xy=turn(yaw)*d.xy;
    vec2 p=vec2(atan(d.y,d.x),asin(clamp(d.z,-1.,1.)));
    float s=stars(p*51.,.075)+.55*stars(p*106.,.105)+.23*stars(p*182.,.11);
    float haze=noise(p*4.)*.55+noise(p*12.)*.3+noise(p*47.)*.15;
    float band=exp(-10.*abs(d.z+.27*d.y+.15*(haze-.5)));
    return vec3(.012,.016,.025)+vec3(.085,.104,.155)*haze*haze*(.38+band*2.)+
            s*vec3(.83,.91,1.);
}

// phi is measured from the observer's radial direction in each ray plane.
// Consecutive intersections of that plane and the equator are pi apart.
vec4 disc(float phi,vec3 eye,vec3 tangent,float row){
    vec2 dims=vec2(textureSize(paths,0));
    float x=1.+phi*(dims.x-2.)/(4.*PI);
    ivec2 k=ivec2(x,row);
    vec2 f=fract(vec2(x,row));
    float a=mix(texelFetch(paths,k,0).r,texelFetch(paths,k+ivec2(1,0),0).r,f.x);
    float c=mix(texelFetch(paths,k+ivec2(0,1),0).r,texelFetch(paths,k+ivec2(1),0).r,f.x);
    // A captured ray jumps from u ≈ .5 to padding. Interpolating that
    // jump alone would invent a bright disc inside the shadow.
    if(max(a,c)>.20 || min(a,c)<=0.) return vec4(0.);
    if(texelFetch(paths,k+ivec2(1,0),0).r==0. ||
       texelFetch(paths,k+ivec2(1,1),0).r==0.) return vec4(0.);
    float u=mix(a,c,f.y);
    if(u<1./32. || u>1./5.99) return vec4(0.);
    float r=1./u;
    vec2 dir=(cos(phi)*eye+sin(phi)*tangent).xy;
    // Keep radial shear bounded during long sessions.
    float phase=yaw-clockTime*.34-4.*sin(clockTime*.23)*(12.*u*sqrt(u)-.34);
    vec2 q=turn(phase+2.4*log(r))*dir;
    // Elongated turbulence follows the orbital flow. Sample in Cartesian
    // coordinates to avoid a visible seam at the polar angle wrap.
    float t=log(r);
    float n=noise(q*3.+t*18.);
    float m=noise(q*8.+t*48.+n);
    float g=noise(q*17.+t*133.+m*1.6);
    float h=noise(q*31.+t*310.+g*1.8);
    float filaments=.24*n+.29*m+.27*g+.20*h;
    float heat=pow(6.*u,1.65);
    float edge=smoothstep(6.,6.35,r)*(1.-smoothstep(16.,32.,r));
    float boost=pow(1.+.85*dir.y*sqrt(8.*u)*cos(pitch)*.52,2.);
    float light=edge*heat*boost*(.15+3.5*filaments*filaments);
    vec3 fire=mix(vec3(1.,.24,.048),vec3(1.,.69,.32),heat);
    vec3 rgb=1.-exp(-fire*light*2.1);
    rgb+=vec3(.07,.14,.43)*smoothstep(.65,2.,light);
    return vec4(rgb,edge*.84);
}
void main(){
    vec2 p=(gl_FragCoord.xy-.5*size)*extent/min(size.x,size.y);
    float b=max(length(p),.0001);
    vec2 dir=p/b;
    vec3 eye=vec3(cos(pitch),0,sin(pitch));
    vec3 tangent=vec3(-dir.y*sin(pitch),dir.x,dir.y*cos(pitch));
    float row=min(sqrt(b/limit),.99999)*float(textureSize(paths,0).y-1);
    float e0=texelFetch(paths,ivec2(0,int(row)),0).r;
    float e1=texelFetch(paths,ivec2(0,int(row)+1),0).r;
    float end=mix(e0,e1,fract(row));
    vec3 col=vec3(.0015,.002,.004);
    if(end>0.) col=sky(eye*cos(end)+tangent*sin(end));
    float phi=atan(eye.z,-tangent.z);
    vec4 front=disc(phi,eye,tangent,row);
    vec4 back=disc(phi+PI,eye,tangent,row);
    vec4 ring=disc(phi+2.*PI,eye,tangent,row);
    col=col*(1.-ring.a)+ring.rgb;
    col=col*(1.-back.a)+back.rgb;
    col=col*(1.-front.a)+front.rgb;
    float delta=abs(b-5.1961524);
    col+=vec3(1.,.72,.42)*(.40*exp(-delta*30.)+.09*exp(-delta*2.4));
    colour=vec4(col,1.);
}
