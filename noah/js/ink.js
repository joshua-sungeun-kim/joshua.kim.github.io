// 목판화 느낌을 내는 셰이더 조각. 나무, 땅, 사람이 함께 쓴다
export const INK = '#1f1813';
export const NOISE = `float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*97.);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;
// 조명을 세 단계로 끊고 그늘에는 칼자국 같은 줄을 넣는다
export const TONE = `float L=dot(outgoingLight,vec3(.333))/max(.001,dot(diffuseColor.rgb,vec3(.333)));
float ha=vW.x*.9+vW.z*.9+vW.y*1.3+vn(vW.xz*1.7+vW.y)*.25, aa=fwidth(ha)*3.;
float l1=smoothstep(.62-aa,.62+aa,abs(fract(ha*3.)-.5)*2.), fade=clamp(1.4-aa*1.6,0.,1.);
vec3 inkc=vec3(.122,.094,.075); float tone=L>.74?1.:L>.42?.8:.56; vec3 oc=diffuseColor.rgb*tone;
oc=mix(oc,inkc,(L>.74?0.:L>.42?.16:.42)*l1*fade);`;
