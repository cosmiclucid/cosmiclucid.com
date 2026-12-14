export function sunResponse(strength: number, active: boolean, dt: number) {
  return strength + ((active ? 1 : 0) - strength) * (1 - Math.exp(-dt * 15));
}

// Both the solar system and the shared planet atlas use the same local disc coordinates.
export const neonSun = `
float hash(vec2 p){
  vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
vec4 renderSun(vec2 p, sampler2D clouds, float time, vec3 cursor){
    const float TAU=6.2831853;
    vec2 delta=p-cursor.xy;
    float hover=cursor.z*(1.-smoothstep(.06,.39,length(delta*vec2(.9,1.15))));
    // A soft lens pulls the surface toward the contact point.
    p -= delta * hover * .52;
    float tick=floor(time*15.);
    float line=hash(vec2(floor(p.y*24.),tick));
    float jump=hover*(1.-smoothstep(.97,1.27,length(p)))*step(.62,line)*(hash(vec2(tick,line))-.5);
    p.x+=jump*.24;
    float d=length(p);
    float z=sqrt(max(0.,1.-d*d));
    vec2 uv=vec2(atan(p.x,z+.0001)/TAU+.5+time*.018,asin(clamp(p.y,-1.,1.))/3.14159+.5);
    float cloud=texture2D(clouds,fract(uv*1.9)).g;
    float grain=texture2D(clouds,fract(uv*5.+cloud*.12-time*.022)).r;
    float a=atan(p.y,p.x+.00001);
    float rays=.5+.5*sin(a*79.+sin(a*23.+time)*4.+time*.8);
    float rim=exp(-abs(d-1.)*16.);
    float halo=exp(-max(0.,d-1.)*4.5);
    vec3 hue=mix(vec3(.09,.18,1.),vec3(.71,.035,1.),smoothstep(-1.,1.,p.x-p.y*.6+cloud*.35));
    vec3 light=hue*(.72+cloud*.44+grain*.36)+vec3(.65,.50,1.)*pow(z,3.)*(.44+grain*.6);
    light+=vec3(.16,.42,1.)*smoothstep(.77,1.,cloud+grain*.29);
    light+=hover*(step(.94,hash(vec2(floor(p.y*95.),tick)))*.32+abs(jump)*vec3(.85,.55,1.));
    float edge=1.-smoothstep(.985,1.012,d);
    vec3 corona=hue*halo*(.48+rays*.18)+vec3(.5,.4,1.)*rim*(.55+rays*.6);
    vec3 color=mix(corona,light+rim*.78,edge);
    // Short alternating RGB scan lines stay inside the cursor's falloff.
    float scan=hash(vec2(floor(p.y*70.),tick));
    color=mix(color,color.bgr*vec3(.38,1.12,1.65),hover*step(.76,scan)*edge);
    color+=hover*step(scan,.16)*edge*vec3(.26,-.21,.08);
    color.rb+=hover*vec2(exp(-abs(length(p+vec2(.045,0.))-1.)*46.),exp(-abs(length(p-vec2(.045,0.))-1.)*46.));
    return vec4(color,max(edge,halo*.75));
}
`;
