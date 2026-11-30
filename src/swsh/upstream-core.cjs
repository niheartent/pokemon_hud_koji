const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
module.exports=function(){
  const dir=path.join(__dirname,'upstream'),meta=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
  const data=fs.readFileSync(path.join(dir,'pkm-hud.js'));
  if(crypto.createHash('sha256').update(data).digest('hex')!==meta.sha256)throw Error('Sword/Shield upstream snapshot checksum mismatch');
  const code=data.toString('utf8');
  const match=code.match(/var PK_VER='([^']+)'/);
  if(!match||match[1]!==meta.version)throw Error('Sword/Shield upstream snapshot version mismatch');
  return code;
};
