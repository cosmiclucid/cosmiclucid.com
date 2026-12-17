import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {homedir} from 'node:os';
import {join} from 'node:path';

const base='/live-room/cms/';
const builtin=/^\/(lucidverse\/web-studio\/work[0-4]\.jpg|amnesia-art\/amnesia\.webp)$/;
function check(condition,status=400){if(!condition)throw Object.assign(new Error(),{status})}
function validDate(value){
  return value===''||(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)
    &&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value);
}
async function body(req,limit){
  const chunks=[];
  let size=0;
  for await(const part of req){
    size+=part.length;
    check(size<=limit,413);
    chunks.push(part);
  }
  return Buffer.concat(chunks);
}
export function createCMS(admin,dir=process.env.LUCID_CALL_DATA_DIR || join(homedir(),'Library/Application Support/Lucid Callroom')){
  const db=new DatabaseSync(join(dir,'portfolio.sqlite'));
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS versions(id INTEGER PRIMARY KEY AUTOINCREMENT, live INTEGER, stamp INTEGER, content TEXT);
    CREATE TABLE IF NOT EXISTS contacts(id TEXT PRIMARY KEY, revision INTEGER NOT NULL, content TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS deals(
      id TEXT PRIMARY KEY, revision INTEGER NOT NULL,
      contactId TEXT NOT NULL REFERENCES contacts(id) ON DELETE RESTRICT,
      title TEXT NOT NULL, stage TEXT NOT NULL, amount INTEGER NOT NULL, next TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS deals_by_contact ON deals(contactId);
    CREATE TABLE IF NOT EXISTS activities(
      id TEXT PRIMARY KEY, contactId TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
      kind TEXT NOT NULL, body TEXT NOT NULL, stamp INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS activities_by_contact ON activities(contactId);
    CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY, label TEXT, bytes BLOB);`);
  function contacts(){
    return db.prepare('SELECT * FROM contacts ORDER BY rowid DESC').all()
      .map(({id,revision,content})=>({id,revision,...JSON.parse(content)}));
  }
  function crm(){
    return {
      contacts:contacts(),
      deals:db.prepare('SELECT * FROM deals ORDER BY rowid DESC').all(),
      activities:db.prepare('SELECT * FROM activities ORDER BY stamp DESC, rowid DESC').all(),
    };
  }
  function hasContact(id){
    return typeof id==='string'&&db.prepare('SELECT 1 FROM contacts WHERE id=?').get(id);
  }
  function changeDeal({id,revision,contactId,title,stage,amount,next},remove){
    check(typeof id==='string'&&Number.isSafeInteger(revision));
    if(remove){
      check(db.prepare('DELETE FROM deals WHERE id=? AND revision=?').run(id,revision).changes,409);
      return;
    }
    check(hasContact(contactId));
    check(typeof title==='string'&&title.trim()&&title.length<=120);
    check(['Anfrage','Gespräch','Angebot','Gewonnen','Verloren'].includes(stage));
    check(Number.isSafeInteger(amount)&&amount>=0&&amount<=99999999999&&validDate(next));
    const values=[contactId,title.trim(),stage,amount,next];
    if(!id){
      check(revision===0);
      db.prepare('INSERT INTO deals(id,revision,contactId,title,stage,amount,next) VALUES(?,1,?,?,?,?,?)')
        .run(randomUUID(),...values);
    }else{
      check(db.prepare(`UPDATE deals SET contactId=?,title=?,stage=?,amount=?,next=?,revision=revision+1
        WHERE id=? AND revision=?`).run(...values,id,revision).changes,409);
    }
  }
  function changeActivity({id,contactId,kind,body},remove){
    if(remove){
      check(typeof id==='string'&&id);
      check(db.prepare('DELETE FROM activities WHERE id=?').run(id).changes,409);
      return;
    }
    check(hasContact(contactId)&&['Notiz','Anruf','E-Mail','Meeting'].includes(kind));
    check(typeof body==='string'&&body.trim()&&body.length<=4000);
    db.prepare('INSERT INTO activities(id,contactId,kind,body,stamp) VALUES(?,?,?,?,?)')
      .run(randomUUID(),contactId,kind,body.trim(),Date.now());
  }
  function changeContact(data,remove){
    const {id,revision}=data;
    check(typeof id==='string'&&Number.isSafeInteger(revision));
    if(remove){
      check(db.prepare(`DELETE FROM contacts WHERE id=? AND revision=?
        AND NOT EXISTS (SELECT 1 FROM deals WHERE contactId=contacts.id)`).run(id,revision).changes,409);
      return;
    }
    const contact={};
    for(const [field,max] of Object.entries({name:120,company:120,email:254,phone:60,stage:30,next:10,notes:4000})){
      check(typeof data[field]==='string'&&data[field].length<=max);
      contact[field]=data[field].trim();
    }
    const {name,email,stage,next}=contact;
    check(name&&['Neu','Im Gespräch','Angebot','Kunde','Abgeschlossen'].includes(stage));
    check(!email||/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email));
    check(validDate(next));
    const content=JSON.stringify(contact);
    if(!id){
      check(revision===0);
      db.prepare('INSERT INTO contacts VALUES(?,1,?)').run(randomUUID(),content);
    }else{
      check(db.prepare('UPDATE contacts SET content=?,revision=revision+1 WHERE id=? AND revision=?').run(content,id,revision).changes,409);
    }
  }
  const latest=live=>db.prepare('SELECT * FROM versions '+(live?'WHERE live=1 ':'')+'ORDER BY id DESC LIMIT 1').get();
  const items=row=>row?JSON.parse(row.content):[];
  function state(){
    const row=latest(false);
    return {revision:row?.id??0,items:items(row),published:latest(true)?.id??0,
      media:db.prepare('SELECT id,label,length(bytes) AS size FROM media ORDER BY rowid DESC').all(),
      history:db.prepare('SELECT id,stamp,content FROM versions WHERE live=1 ORDER BY id DESC LIMIT 10').all()
        .map(r=>({id:r.id,stamp:r.stamp,items:items(r)}))};
  }
  async function handle(req,res){
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    function json(data,code=200){
      res.writeHead(code,{'Content-Type':'application/json'});
      res.end(JSON.stringify(data));
    }
    try{
      const path=req.url.split('?')[0];
      const get=req.method==='GET';
      if(get&&path===base+'public')return json({items:items(latest(true))});
      const authorized=()=>admin(/^Bearer ([\w-]{43})$/.exec(req.headers.authorization??'')?.[1]);
      if(get&&path.startsWith(base+'image/')){
        check(items(latest(true)).some(p=>p.img===path)||authorized(),404);
        const row=db.prepare('SELECT bytes FROM media WHERE id=?').get(path.slice((base+'image/').length));
        check(row,404);
        res.writeHead(200,{'Content-Type':'image/webp','Content-Security-Policy':"default-src 'none'"});
        return res.end(row.bytes);
      }
      check(authorized(),403);
      if(get&&path===base+'session')return json({ok:true});
      if(get&&path===base+'state')return json(state());
      if(get&&path===base+'contacts')return json(contacts());
      if(get&&path===base+'crm')return json(crm());
      const host=req.headers.host;
      const local=['localhost','127.0.0.1'].includes(host?.split(':')[0]);
      const allowed=local?'http://'+host:'https://louislucid.com';
      check(req.method==='POST'&&req.headers.origin===allowed,403);
      const mutation=/^\/live-room\/cms\/(contacts|deals|activities)(\/delete)?$/.exec(path);
      if(mutation){
        const data=JSON.parse((await body(req,32768)).toString());
        check(authorized(),403);
        const [,resource,remove]=mutation;
        const change={contacts:changeContact,deals:changeDeal,activities:changeActivity}[resource];
        change(data,Boolean(remove));
        return json(resource==='contacts'?contacts():crm());
      }
      if(path===base+'upload'){
        const data=await body(req,4*1024*1024);
        check(authorized(),403);
        check(req.headers['content-type']==='image/webp'&&data.length>=20&&data.toString('ascii',0,4)==='RIFF'&&data.toString('ascii',8,12)==='WEBP'&&data.readUInt32LE(4)===data.length-8);
        check(db.prepare('SELECT coalesce(sum(length(bytes)),0) AS total FROM media').get().total+data.length<=512*1024*1024,413);
        const id=randomUUID();
        const label=new URL(req.url,'http://local').searchParams.get('label')?.slice(0,90)||'Cover';
        db.prepare('INSERT INTO media VALUES(?,?,?)').run(id,label,data);
        return json({id,label,size:data.length});
      }
      check(path===base+'save'||path===base+'publish',404);
      const data=JSON.parse((await body(req,65536)).toString());
      check(authorized(),403);
      check(data.revision===(latest(false)?.id??0),409);
      check(Array.isArray(data.items)&&data.items.length>0&&data.items.length<=40);
      const projects=data.items.map(({title,type,path,img})=>{
        for(const v of [title,type,path,img])check(typeof v==='string'&&v.trim()&&v===v.trim());
        check(title.length<=80&&type.length<=70&&path.length<=512&&!/[\\\s\u0000-\u001f]/.test(path));
        const url=new URL(path,'https://louislucid.com');
        check((/^https:\/\//.test(path)||/^\/(?!\/)/.test(path))&&url.protocol==='https:'&&!url.username&&!url.password);
        const prefix=base+'image/';
        check(builtin.test(img)||(img.startsWith(prefix)&&db.prepare('SELECT 1 FROM media WHERE id=?').get(img.slice(prefix.length))));
        return {title,type,path,img};
      });
      db.prepare('INSERT INTO versions(live,stamp,content) VALUES(?,?,?)').run(Number(path===base+'publish'),Date.now(),JSON.stringify(projects));
      json(state());
    }catch(error){if(!res.headersSent)json({error:true},error.status??400)}
  }
  return {handle,close:()=>db.close()};
}
