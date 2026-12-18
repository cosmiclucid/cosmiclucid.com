import { useEffect, useRef } from 'react';
import { translate, useLanguage, type Language } from '../i18n/LanguageProvider';
import type { World } from './planetWorlds';

type TitleId = World['id'] | 'fitness';

// Balance the two lines in each language before projecting them together.
// Translating one row at a time breaks word order in Spanish and Russian.
const rows = {
  marketing:  {en:'Social Media|Marketing', de:'Social Media|Marketing', es:'Marketing en|redes sociales', ru:'Маркетинг|в соцсетях'},
  websites:   {en:'Websites|& Apps', de:'Websites|& Apps', es:'Sitios web|y apps', ru:'Сайты|и приложения'},
  production: {en:'Audio Visual|Production', de:'Audiovisuelle|Produktion', es:'Producción|audiovisual', ru:'Аудиовизуальный|продакшен'},
} satisfies Record<string, Record<Language,string>>;

function titleLines(id:TitleId, language:Language) {
  if(id==='marketing'||id==='websites'||id==='production') {
    return rows[id][language].toLocaleUpperCase(language).split('|');
  }
  if(id==='fitness')return ['FITNESS'];
  const name={photography:'Photo',audio:'Audio',film:'Film',about:'Meet Louis'}[id];
  return [translate(name,language).toLocaleUpperCase(language)];
}

// Dimensions are in a 160 x 60 design space. Ink, bevel and reflected light
// come from the corresponding planet, independent of the scene's illumination.
const titles = {
  marketing:   { height:14.5, glow:'#ffa91b', tint:'#ffdf9a', edge:'#83500a' },
  websites:    { height:17.5, glow:'#b964ff', tint:'#dfbaff', edge:'#572186' },
  production:  { height:14.5, glow:'#ff6a21', tint:'#ffd4b1', edge:'#842907' },
  photography: { height:28, glow:'#94bfff', tint:'#d1e4ff', edge:'#354f7d' },
  audio:       { height:28, glow:'#1ddfff', tint:'#b3f6ff', edge:'#065876' },
  film:        { height:32, glow:'#ff47cb', tint:'#ffbce9', edge:'#88115e' },
  about:       { height:17, glow:'#4ce9ed', tint:'#bcfaff', edge:'#085465' },
  fitness:     { height:19.5, glow:'#c266ff', tint:'#dcb6ff', edge:'#591d88' },
} satisfies Record<TitleId, {height:number; glow:string; tint:string; edge:string}>;

const font = '40px Michroma, sans-serif';
const resolution = 4;
const width = 160*resolution, height = 60*resolution;

// Invert the perspective camera for each screen column. All parts of the
// inscription share one surface, including the spaces and the second row.
const distance = 1.65, halfArc = .84;
const span = Math.sin(halfArc)/(distance+1-Math.cos(halfArc));
const columns = Array.from({length:width+1}, (_,i)=>{
  const screen = 2*i/width-1;
  const ray = screen*span;
  const angle = Math.asin((distance+1)*ray/Math.hypot(1,ray))-Math.atan(ray);
  // Give the outer edges of the texture more space on small planets.
  const uv = .62*angle/halfArc + .38*screen;
  return {
    u:Math.max(0,Math.min(width,width*.5*(1+uv))),
    scale:distance/(distance+1-Math.cos(angle)),
  };
});

function paint(canvas:HTMLCanvasElement, title:typeof titles[keyof typeof titles], lines:string[]) {
  const face=document.createElement('canvas');
  face.width=width;
  face.height=height;
  const pen=face.getContext('2d');
  const output=canvas.getContext('2d');
  if(!pen || !output)return;
  pen.scale(resolution,resolution);
  pen.font=font;
  pen.lineJoin='round';
  const cap=title.height;
  const capHeight=pen.measureText('H').actualBoundingBoxAscent || 30;

  lines.forEach((line,i)=>{
    const metrics=pen.measureText(line);
    const lineWidth=i===0 ? 148 : /^(&|Y) /.test(line) ? 114 : 138;
    const baseline=30+cap*(.45+(i-(lines.length-1)/2)*1.31);
    pen.save();
    pen.translate(80,baseline);
    pen.scale(lineWidth/metrics.width,cap/capHeight);
    const left=-metrics.width/2;
    const metal=pen.createLinearGradient(0,-capHeight,0,0);
    metal.addColorStop(0,'white');
    metal.addColorStop(.4,'white');
    metal.addColorStop(.89,title.tint);
    metal.addColorStop(1,'white');
    // The recessed back of the inscription is slightly narrower, so its
    // coloured side faces show through towards the ends of the line.
    pen.save();
    pen.scale(.983,1);
    pen.strokeStyle=title.edge;
    pen.lineWidth=5;
    pen.strokeText(line,left,2.4);
    pen.restore();
    pen.strokeStyle=title.glow;
    pen.lineWidth=4.1;
    pen.strokeText(line,left,.45);
    pen.strokeStyle=metal;
    pen.lineWidth=2.8;
    pen.strokeText(line,left,0);
    pen.fillStyle=metal;
    pen.fillText(line,left,0);
    pen.restore();
  });

  // Soft falloff at the two receding edges, with no rectangular backing.
  const shade=pen.createLinearGradient(0,0,160,0);
  shade.addColorStop(0,'#160d285e');
  shade.addColorStop(.28,'transparent');
  shade.addColorStop(.72,'transparent');
  shade.addColorStop(1,'#160d285e');
  pen.globalCompositeOperation='source-atop';
  pen.fillStyle=shade;
  pen.fillRect(0,0,160,60);

  output.clearRect(0,0,width,height);
  for(let x=0;x<width;x++){
    const {u,scale}=columns[x];
    output.drawImage(face,u,0,columns[x+1].u-u,height,x,(1-scale)*height*.52,1,height*scale);
  }
}

export function PlanetTitle({id}:{id:TitleId}) {
  const ref=useRef<HTMLCanvasElement>(null);
  const title=titles[id];
  const {language}=useLanguage();
  useEffect(()=>{
    const canvas=ref.current;
    if(!canvas)return;
    let active=true;
    const draw=()=>{
      if(active)paint(canvas,title,titleLines(id,language));
    };
    if(document.fonts.check(font))draw();
    else document.fonts.load(font).then(draw,draw);
    return ()=>{active=false;};
  },[id,title,language]);
  return <canvas ref={ref} className="lv-equator" width={width} height={height}
    style={{color:title.glow}} aria-hidden="true"/>;
}
