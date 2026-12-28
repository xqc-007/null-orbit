#version 300 es
precision highp float;
uniform sampler2D scene;
uniform vec2 size;
out vec4 colour;
vec3 blur(vec2 p,float level){
    vec2 o=vec2(.47,.47)*exp2(level)/size;
    return .25*(textureLod(scene,p+o,level).rgb+textureLod(scene,p-o,level).rgb+
        textureLod(scene,p+vec2(o.x,-o.y),level).rgb+textureLod(scene,p+vec2(-o.x,o.y),level).rgb);
}
void main(){
    vec2 p=gl_FragCoord.xy/size;
    vec3 base=textureLod(scene,p,0.).rgb;
    vec3 glow=.18*blur(p,3.)+.25*blur(p,5.)+.23*blur(p,6.);
    vec3 result=base+glow*vec3(1.,.69,.46)*(1.-base*.66);
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    colour=vec4(result*(1.-.69*dot(p-.5,p-.5))+(grain-.5)*.016,1.);
}
