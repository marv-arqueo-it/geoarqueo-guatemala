'use strict';
// Valida el archivo descargado por el administrador. Sin credenciales, red,
// commits ni despliegue. Solo reemplaza el JSON público si se indica --aplicar.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const destination=path.join(root,'data','sitios-autorizados.json');
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function read(file){return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));}
function count(s){if(!/^\d+$/.test(s)||!Number.isSafeInteger(Number(s)))throw Error('Cantidad esperada inválida');return Number(s);}
function validate(base,autorizados,deptFeatures,munFeatures,expected){
  const ctx=vm.createContext({document:{addEventListener(){}},console});
  vm.runInContext(fs.readFileSync(path.join(root,'js','app.js'),'utf8'),ctx);
  const combined=ctx.combinarCatalogos(base,autorizados);
  const departments=new Set(deptFeatures.map(f=>norm(f.properties.shapeName)));
  const municipalities=new Set(munFeatures.map(f=>JSON.stringify([norm(f.properties.departamento),norm(f.properties.municipio)])));
  for(const r of autorizados){
    if(!departments.has(norm(r.departamento)))throw Error('Departamento sin referencia en cartografía');
    if(r.municipio!==null&&!municipalities.has(JSON.stringify([norm(r.departamento),norm(r.municipio)])))throw Error('Municipio sin referencia cartográfica');
  }
  const dept=autorizados.filter(r=>norm(r.departamento)===norm(expected.departamento));
  const municipal=dept.filter(r=>r.municipio!==null).length, departamental=dept.length-municipal;
  if(autorizados.length!==expected.total||municipal!==expected.municipal||departamental!==expected.departamental)
    throw Error('Los conteos no coinciden con el inventario de autorizaciones de Supabase');
  return {autorizadas:autorizados.length,municipales_departamento:municipal,departamentales_departamento:departamental,
    historicas:base.length,adicionales:combined.length-base.length,total_geoportal:combined.length};
}
function main(){
  const [archivo,departamento,municipales,departamentales,total,flag,...rest]=process.argv.slice(2);
  if(!archivo||!departamento||municipales===undefined||departamentales===undefined||total===undefined||rest.length||(flag&&flag!=='--aplicar'))
    throw Error('Uso: node scripts/importar_publicaciones.cjs ARCHIVO DEPARTAMENTO MUNICIPALES DEPARTAMENTALES TOTAL [--aplicar]');
  if(fs.realpathSync(archivo)===fs.realpathSync(destination))throw Error('Usa la descarga reciente del Gestor, no el archivo del repositorio');
  const bytes=fs.readFileSync(archivo), autorizados=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
  const base=read(path.join(root,'data','guatemala.json')), anterior=read(destination);
  const departamentos=read(path.join(root,'data','guatemala-departamentos.geojson')), municipios=read(path.join(root,'data','guatemala-municipios.geojson'));
  if(departamentos.type!=='FeatureCollection'||departamentos.features.length!==22||
     municipios.type!=='FeatureCollection'||municipios.features.length!==340)throw Error('Cartografía de referencia incompleta');
  const result=validate(base,autorizados,departamentos.features,municipios.features,{
    departamento,municipal:count(municipales),departamental:count(departamentales),total:count(total)});
  const ids=new Set(autorizados.map(r=>r.id));
  result.retiradas_desde_exportacion_previa=anterior.filter(r=>!ids.has(r.id)).length;
  result.sha256_descarga=crypto.createHash('sha256').update(bytes).digest('hex');
  console.log(JSON.stringify(result,null,2));
  if(flag==='--aplicar'){
    const temp=destination+'.tmp-'+process.pid;
    try{fs.writeFileSync(temp,JSON.stringify(autorizados,null,2)+'\n',{encoding:'utf8',flag:'wx'});fs.renameSync(temp,destination);}
    finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}
    console.log('[OK] Catálogo autorizado reemplazado. Revisar diff; no se hizo commit ni despliegue.');
  }else console.log('[OK] Validación completada sin modificar archivos. Usa --aplicar tras comprobar los conteos.');
}
module.exports={validate};
if(require.main===module){try{main();}catch(e){console.error('[ERROR]',e.message);process.exitCode=1;}}
