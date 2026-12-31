'use strict';
// Recibe únicamente la exportación documental completa del Gestor.
// No usa credenciales, no publica, no cambia la lista territorial.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'), destination=path.join(root,'data','documentacion-autorizada.json');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
function validate(base,territorial,docs,expected,anterior=[]){
 const ctx=vm.createContext({document:{addEventListener(){}},console});
 vm.runInContext(fs.readFileSync(path.join(root,'js','app.js'),'utf8'),ctx);
 const catalogo=ctx.combinarCatalogos(base,territorial);
 const combinado=ctx.combinarDocumentacion(catalogo,territorial,docs);
 if(!Number.isSafeInteger(expected)||expected<0||docs.length!==expected)
   throw Error('Total documental distinto de la consulta de producción');
 const ids=new Set(docs.map(r=>r.id));
 return {documentos_autorizados:docs.length,total_geoportal:combinado.length,
   campos_texto:docs.reduce((a,r)=>a+Object.keys(r.campos).length,0),
   caracteristicas:docs.reduce((a,r)=>a+Object.keys(r.caracteristicas).length,0),
   retirados_desde_exportacion_previa:anterior.filter(r=>!ids.has(r.id)).length};
}
function main(){
 const [archivo,total,flag,...rest]=process.argv.slice(2);
 if(!archivo||total===undefined||!/^\d+$/.test(total)||rest.length||(flag&&flag!=='--aplicar'))
   throw Error('Uso: node scripts/importar_documentacion.cjs ARCHIVO TOTAL [--aplicar]');
 if(fs.realpathSync(archivo)===fs.realpathSync(destination))throw Error('Usa la descarga reciente del Gestor, no el archivo del repositorio');
 const bytes=fs.readFileSync(archivo),docs=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
 const base=read(path.join(root,'data','guatemala.json')),territorial=read(path.join(root,'data','sitios-autorizados.json')),anterior=read(destination);
 const result=validate(base,territorial,docs,Number(total),anterior);
 result.sha256_descarga=crypto.createHash('sha256').update(bytes).digest('hex');
 console.log(JSON.stringify(result,null,2));
 if(flag==='--aplicar'){
   const temp=destination+'.tmp-'+process.pid;
   try{fs.writeFileSync(temp,JSON.stringify(docs,null,2)+'\n',{encoding:'utf8',flag:'wx'});fs.renameSync(temp,destination);}
   finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}
   console.log('[OK] Documentación autorizada reemplazada; revisar diff. No se publicó.');
 }else console.log('[OK] Validación documental sin escribir. Usa --aplicar tras comprobar los conteos y contenidos.');
}
module.exports={validate};
if(require.main===module){try{main()}catch(e){console.error('[ERROR]',e.message);process.exitCode=1}}
