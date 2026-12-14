import ts from 'typescript';
import {readFile,readdir,writeFile} from 'node:fs/promises';
const entries=new Map();
const keys=new Set(['title','description','label','subline','subLine','subtitle','tagline','heroTitle','intro','cta','highlights','servicesTitle','servicesSubline','processTitle','processSubtitle','whyTitle','whyText','reviewTitle','reviewText','paragraphs','buttonText','salesHeadline','selling','shortText','badge','quote','text','caption','name','role','heading','subheading','alt','featuredImageAlt','imageAlt','content']);
function add(s,file){s=s.replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();if(s.length>1&&/[a-zA-ZÀ-žА-я]/u.test(s)&&!s.startsWith('/')&&!s.startsWith('http')&&!s.includes('rgba('))entries.set(s,(entries.get(s)||[]).concat(file));}
async function scan(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=dir+'/'+e.name;if(e.isDirectory()){if(!['figma','hooks','lib','lightswind'].includes(e.name))await scan(p);continue;}if(!/\.tsx$/.test(p)||/zService|zServices/.test(p))continue;const s=await readFile(p,'utf8'),sf=ts.createSourceFile(p,s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);function visit(n){if(ts.isJsxText(n))add(n.text,p);if(ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n)){let par=n.parent;let prop;for(let i=0;par&&i<4;i++,par=par.parent){if(ts.isPropertyAssignment(par)){prop=par.name.getText(sf).replace(/['"]/g,'');break;}}const attr=ts.isJsxAttribute(n.parent)?n.parent.name.getText(sf):null;if(keys.has(prop)||['aria-label','title','alt','placeholder','label'].includes(attr))add(n.text,p);}
ts.forEachChild(n,visit);}visit(sf);}}
await scan('src/pages');await scan('src/components');
for(const meta of Object.values(JSON.parse(await readFile('src/seo/pages.json','utf8')))){add(meta.title,'meta');add(meta.description,'meta');}
const result=[...entries].map(([text,files],id)=>({id,text,file:files[0]}));await writeFile('/private/tmp/louislucid-copy.json',JSON.stringify(result,null,2));
console.log('Entries',result.length,'words',result.reduce((a,x)=>a+x.text.split(' ').length,0));
console.log(result.filter(x=>!/(Impressum|Datenschutz)/.test(x.file)).map(x=>x.id+' '+x.text).join('\n'));
