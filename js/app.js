'use strict';
const dataUrl='data/guatemala.json';
let records=[],map,markers,baseControl,catalogPage=0; const pageSize=12;
const $=id=>document.getElementById(id);
const escapeText=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* Recepcion exclusiva de exportaciones publicas de GeoArqueo Gestor.
   La lista debe proceder del administrador, no de un paquete privado ETL. */
function combinarCatalogos(base,autorizados){
 if(!Array.isArray(base)||!Array.isArray(autorizados))throw Error('Catálogos inválidos');
 const claves=['id','nombre','departamento','municipio','precision_geografica','geometry'];
 const historicos=new Map(base.map(r=>[r.id,r]));
 if(historicos.size!==base.length)throw Error('Identificadores históricos duplicados');
 const vistos=new Set(),nuevos=[];
 for(const r of autorizados){
  if(!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).length!==claves.length||!claves.every(k=>Object.hasOwn(r,k)))throw Error('Publicación fuera del esquema autorizado');
  if(typeof r.id!=='string'||!/^GT-[A-Za-z0-9-]+$/.test(r.id)||vistos.has(r.id))throw Error('Identificador público inválido o duplicado');
  vistos.add(r.id);
  if(typeof r.nombre!=='string'||!r.nombre.trim()||typeof r.departamento!=='string'||!r.departamento.trim()||(r.municipio!==null&&(typeof r.municipio!=='string'||!r.municipio.trim())))throw Error('Datos territoriales inválidos');
  if(r.geometry!==null||!['municipal','departamental'].includes(r.precision_geografica)||(r.municipio!==null&&r.precision_geografica!=='municipal'))throw Error('Precisión pública no permitida');
  // Una autorización del Gestor sobre una ficha histórica no crea otra ficha
  // ni modifica el catálogo original. Un conflicto de identidad se bloquea.
  const anterior=historicos.get(r.id);
  if(anterior){
   if(anterior.nombre!==r.nombre||anterior.departamento!==r.departamento)throw Error('Conflicto de identidad con el inventario histórico');
   continue;
  }
  nuevos.push({id:r.id,nombre:r.nombre,departamento:r.departamento,municipio:r.municipio,geometry:null,precision_geografica:r.municipio?'municipal':'departamental',periodo:'No determinado',descripcion:(r.municipio||r.departamento)+' · Información territorial autorizada',publicacion_gestor:true});
 }
 return [...base,...nuevos];
}
// ETL-15F: documentación pública separada del catálogo territorial.
const camposDocumentales={
 region:'Región',temporalidad:'Temporalidad',primer_reporte:'Primer reporte',
 antecedentes:'Antecedentes',historia:'Historia',hallazgos:'Hallazgos arqueológicos',
 arquitectura:'Arquitectura',distribucion_espacial:'Distribución espacial',bibliografia:'Bibliografía'
};
const tiposDocumentales=['edificios','plazas','juego_pelota','monumentos','arte_rupestre'];
const estadosDocumentales={
 documentado:'Documentado históricamente',
 no_identificado:'No identificado en la documentación consultada',
 sin_informacion:'Sin información documental',
 destruccion_reportada:'Destrucción reportada en la documentación'
};
function objetoPublico(x){return !!x&&typeof x==='object'&&!Array.isArray(x)}
function textoPublicable(x,max){
 // Refuerzo del contrato de exportación; no sustituye la revisión humana.
 return typeof x==='string'&&x.trim().length>0&&Array.from(x.trim()).length<=max
  && !/https?:\/\/|www[.]|@|aportes-privados|service_role|[a-z]:[\\/]|[0-9]{2,3}[.][0-9]{4,}|[0-9]{1,3}[°º]|[0-9]{6,}[\s,;]+[0-9]{6,}|\x00/i.test(x);
}
function validarDocumentacion(lista,territoriales){
 if(!Array.isArray(lista)||!Array.isArray(territoriales))throw Error('Documentación autorizada inválida');
 const ids=new Set(territoriales.map(r=>r.id)), vistos=new Set();
 const resultado=new Map();
 for(const d of lista){
  if(!objetoPublico(d)||Object.keys(d).length!==4||!['id','campos','caracteristicas','referencia'].every(k=>Object.hasOwn(d,k)))
   throw Error('Documento fuera del esquema público');
  if(typeof d.id!=='string'||!/^GT-[A-Za-z0-9-]+$/.test(d.id)||!ids.has(d.id)||vistos.has(d.id))
   throw Error('Documento duplicado o sin autorización territorial');
  if(!objetoPublico(d.campos)||!objetoPublico(d.caracteristicas)||!textoPublicable(d.referencia,1500))
   throw Error('Contenido documental inválido');
  const entries=Object.entries(d.campos), features=Object.entries(d.caracteristicas);
  if(entries.length+features.length<1||entries.length+features.length>14)
   throw Error('Selección documental inválida');
  if(entries.some(([k,v])=>!Object.hasOwn(camposDocumentales,k)||!textoPublicable(v,5000))
   ||features.some(([k,v])=>!tiposDocumentales.includes(k)||typeof v!=='string'||!Object.hasOwn(estadosDocumentales,v)))
   throw Error('Campo, estado o texto documental fuera del contrato');
  vistos.add(d.id);
  resultado.set(d.id,{id:d.id,campos:Object.fromEntries(entries),caracteristicas:Object.fromEntries(features),referencia:d.referencia});
 }
 return resultado;
}
function combinarDocumentacion(catalogo,territoriales,lista){
 const docs=validarDocumentacion(lista,territoriales), ids=new Set(catalogo.map(r=>r.id));
 if([...docs.keys()].some(id=>!ids.has(id)))throw Error('Documento sin ficha del catálogo');
 return catalogo.map(r=>{
  const d=docs.get(r.id);
  if(!d)return r;
  // El inventario histórico y su matriz mantienen sus valores originales;
  // la nueva autorización se muestra como documentación complementaria.
  if(!r.publicacion_gestor)return {...r,documentacion_gestor:d};
  const periodo=d.campos.temporalidad||r.periodo;
  return {...r,documentacion_gestor:d,periodo,
   descripcion:(r.municipio||r.departamento)+' · '+(d.campos.temporalidad||'Información documental autorizada')};
 });
}
async function cargarPublicacionesAutorizadas(base){
 const status=$('publication-status');
 let territoriales,lista;
 try{
  const respuesta=await fetch('data/sitios-autorizados.json',{cache:'no-cache'});
  if(!respuesta.ok)throw Error('HTTP '+respuesta.status);
  territoriales=await respuesta.json();
  lista=combinarCatalogos(base,territoriales);
 }catch(error){if(status)status.textContent='No se pudo cargar el catálogo adicional autorizado; se conserva el inventario anterior.';console.warn(error);return base}
 const total=(lista.length-base.length)+' fichas adicionales autorizadas.';
 try{
  const respuesta=await fetch('data/documentacion-autorizada.json',{cache:'no-cache'});
  if(!respuesta.ok)throw Error('HTTP '+respuesta.status);
  const documentos=await respuesta.json();
  const resultado=combinarDocumentacion(lista,territoriales,documentos);
  if(status)status.textContent=total+' '+documentos.length+' fichas con documentación autorizada por el Gestor.';
  return resultado;
 }catch(error){
  // Ante un archivo documental inválido o desincronizado, no mostrar ninguno
  // de sus textos. Se mantiene la información territorial y el legado.
  if(status)status.textContent=total+' Documentación adicional no disponible.';
  console.warn(error);return lista;
 }
}

function card(r){return `<article class="site-card"><div class="art" aria-hidden="true">⌖</div><div class="inside"><span class="tag">Ficha documental</span><h3>${escapeText(r.nombre)}</h3><p>${escapeText(r.descripcion)}</p><button type="button" data-id="${escapeText(r.id)}">Consultar ficha →</button></div></article>`;}
function openRecord(id){const r=records.find(x=>x.id===id);if(!r)return;$('dialog-title').textContent=r.nombre;$('dialog-location').textContent=r.departamento+', '+(r.municipio||'Municipio no determinado');$('dialog-description').textContent=r.descripcion;const c=r.documentacion_gestor?.campos||{};const fields=r.publicacion_gestor?[['Código',r.id],['Departamento',r.departamento],['Municipio',r.municipio],...['temporalidad','region','primer_reporte'].filter(k=>Object.hasOwn(c,k)).map(k=>[camposDocumentales[k],c[k]]),['Precisión',r.precision_geografica],['Origen','GeoArqueo Gestor – información autorizada'],['Referencia documental',r.documentacion_gestor?.referencia||'No incluida en la exportación pública']]:[['Código',r.id],['Departamento',r.departamento],['Municipio',r.municipio],['Temporalidad',r.periodo],['Región',r.region],['Primer reporte',r.primer_reporte||'No determinado'],['Precisión',r.precision_geografica],['Obra','Investigaciones arqueológicas en Guatemala: Inventario por departamentos de sitios arqueológicos'],['Institución','Departamento de Investigaciones Arqueológicas, Históricas y Antropológicas'],['Referencia',`${r.fuente.documento} · páginas PDF ${r.fuente.pagina_inicio}–${r.fuente.pagina_fin}`],['Sistematización','GeoArqueo Guatemala – Arqueología Guatemalteca']];$('dialog-fields').replaceChildren();for(const [k,v] of fields){const dt=document.createElement('dt');dt.textContent=k;const dd=document.createElement('dd');dd.textContent=v??'No determinado';$('dialog-fields').append(dt,dd)}renderFicheSections(r);$('site-dialog').showModal()}
function filtered(){const q=normalize($('search').value),d=$('department').value,m=$('municipality').value,p=$('period').value;return records.filter(r=>(!$('arqueo-feature')?.value||hasFeature(r,$('arqueo-feature').value))&&(!q||normalize(`${r.nombre} ${r.departamento} ${r.municipio||''}`).includes(q))&&(!d||normalize(r.departamento)===normalize(d))&&(!m||normalize(r.municipio)===normalize(m))&&(!p||r.periodo===p))}

/* Referencias aproximadas de cabeceras municipales, NO coordenadas arqueológicas. */
const municipalSeats={'guatemala':[14.634,-90.506],'villa nueva':[14.526,-90.588],'villa canales':[14.482,-90.534],'mixco':[14.633,-90.607],'san pedro ayampuc':[14.779,-90.453],'santa catarina pinula':[14.571,-90.499],'chinautla':[14.702,-90.500],'amatitlan':[14.477,-90.634],'palencia':[14.667,-90.358],'chuarrancho':[14.818,-90.516],'san jose pinula':[14.546,-90.411],'fraijanes':[14.465,-90.440],'san juan sacatepequez':[14.718,-90.644],'san miguel petapa':[14.502,-90.558],'san raymundo':[14.765,-90.595]};
// Los puntos son centros de referencia de límites administrativos; nunca coordenadas de sitios.
const municipalReferencePoints=new Map();
function territoryPoint(d,m){
 if(m){
  const key=JSON.stringify([normalize(d),normalize(m)]);
  if(municipalReferencePoints.has(key))return municipalReferencePoints.get(key);
  // La capa visible cambia con los filtros. Usar el inventario nacional
  // permite ver las referencias municipales sin seleccionar departamento.
  const feature=municipalFeatures.find(f=>normalize(f.properties.departamento)===normalize(d)&&normalize(f.properties.municipio)===normalize(m));
  if(feature&&typeof L!=='undefined'){
   const bounds=L.geoJSON(feature).getBounds();
   if(bounds.isValid()){const center=bounds.getCenter();municipalReferencePoints.set(key,center);return center;}
  }
  return normalize(d)==='guatemala'?municipalSeats[normalize(m)]:null;
 }
 const f=departmentsLayer?.getLayers().find(l=>normalize(l.feature.properties.shapeName)===normalize(d));return f?.getBounds().getCenter()||null;
}
function focusTerritory(){if(!map)return;const d=$('department').value,m=$('municipality').value;if(!d){if(departmentsLayer)map.fitBounds(departmentsLayer.getBounds(),{padding:[12,12]});else map.setView([15.55,-90.25],7);return}const layer=m?municipalLayer?.getLayers().find(l=>normalize(l.feature.properties.departamento)===normalize(d)&&normalize(l.feature.properties.municipio)===normalize(m)):departmentsLayer?.getLayers().find(l=>normalize(l.feature.properties.shapeName)===normalize(d));if(layer){map.fitBounds(layer.getBounds(),{padding:[20,20],maxZoom:12});return}const point=territoryPoint(d,m);if(point)map.setView(point,m?12:9)}
function drawReferencePoints(rows){if(!markers)return;const groups=new Map();for(const r of rows){const exact=r.precision_geografica==='exacta'&&r.geometry?.type==='Point'&&Array.isArray(r.geometry.coordinates)&&r.geometry.coordinates.length===2&&r.geometry.coordinates.every(Number.isFinite)&&Math.abs(r.geometry.coordinates[0])<=180&&Math.abs(r.geometry.coordinates[1])<=90;const key=exact?r.id:JSON.stringify([r.departamento,r.municipio||'']);if(!groups.has(key))groups.set(key,{rows:[],exact});groups.get(key).rows.push(r)}let count=0;for(const g of groups.values()){const r=g.rows[0],p=g.exact?[r.geometry.coordinates[1],r.geometry.coordinates[0]]:territoryPoint(r.departamento,r.municipio);if(!p)continue;const label=g.exact?r.nombre:(r.municipio||r.departamento+' (sin municipio)');const marker=L.marker(p,{title:label,fichaCount:g.rows.length,icon:L.divIcon({className:'arqueo-cluster',html:'<span>'+g.rows.length+'</span>',iconSize:[42,42]})});const popup=document.createElement('div');const title=document.createElement('strong');title.textContent=label+' · '+g.rows.length+' ficha(s)';popup.append(title);const note=document.createElement('p');note.textContent=g.exact?'Ubicación arqueológica':'Referencia territorial aproximada; no es ubicación del sitio.';popup.append(note);const list=document.createElement('div');list.style.maxHeight='200px';list.style.overflowY='auto';for(const item of g.rows){const btn=document.createElement('button');btn.type='button';btn.className='result';btn.textContent=item.nombre;btn.addEventListener('click',()=>openRecord(item.id));list.append(btn)}popup.append(list);marker.bindPopup(popup,{maxWidth:300});markers.addLayer(marker);count++}$('cluster-status').textContent=rows.length+' fichas filtradas · '+count+' referencias territoriales visibles. Los números indican fichas.';}

function renderCatalog(rows){const pages=Math.max(1,Math.ceil(rows.length/pageSize));catalogPage=Math.max(0,Math.min(catalogPage,pages-1));$('cat-total').textContent=records.length;$('cat-municipal').textContent=records.filter(r=>r.municipio).length;$('cat-dept').textContent=records.filter(r=>r.precision_geografica==='departamental').length;$('cat-visible').textContent=rows.length;$('cards').innerHTML=rows.slice(catalogPage*pageSize,(catalogPage+1)*pageSize).map(card).join('')||'<p>No hay fichas para los filtros seleccionados.</p>';$('cat-page').textContent='Página '+(catalogPage+1)+' de '+pages;$('cat-prev').disabled=catalogPage===0;$('cat-next').disabled=catalogPage>=pages-1;}
function render(){const list=filtered();renderStats(list);renderArchaeology(list);$('count').textContent=`${list.length} fichas documentales`;catalogPage=0;renderCatalog(list);const out=$('results-list');out.replaceChildren();if(markers)markers.clearLayers();for(const r of list){const btn=document.createElement('button');btn.className='result';btn.type='button';const strong=document.createElement('strong');strong.textContent=r.nombre;const small=document.createElement('small');small.textContent=r.municipio||'Municipio no determinado';btn.append(strong,small);btn.addEventListener('click',()=>openRecord(r.id));out.append(btn)}if(!list.length)out.textContent='No se encontraron fichas.';drawReferencePoints(list);colorMunicipalities(list);if(departmentsLayer)departmentsLayer.setStyle(f=>({fillOpacity:list.some(r=>normalize(r.departamento)===normalize(f.properties.shapeName))?.32:.06}));}
function initMap(){if(typeof L==='undefined'){$('map').textContent='No se pudo cargar Leaflet. Revisa tu conexión a Internet.';return false}map=L.map('map',{scrollWheelZoom:false}).setView([15.55,-90.25],7);const streets=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(map);const satellite=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:18,attribution:'Imagery &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community'});baseControl=L.control.layers({'Mapa convencional':streets,'Imagen satelital (Esri)':satellite},null,{collapsed:true}).addTo(map);let tileFailures=0;for(const layer of [streets,satellite]){layer.on('tileerror',()=>{if(map.hasLayer(layer)&&++tileFailures>=3)$('basemap-status').textContent='Algunos mosaicos no cargaron. Prueba otro mapa base o revisa tu conexión.'});}map.on('baselayerchange',e=>{tileFailures=0;$('basemap-status').textContent=e.layer===satellite?'Imagen satelital: fecha y resolución variables; no es evidencia arqueológica por sí sola.':'Mapa convencional activo.';});markers=(typeof L.markerClusterGroup==='function'?L.markerClusterGroup({maxClusterRadius:55,showCoverageOnHover:false,chunkedLoading:false,spiderfyOnMaxZoom:true,iconCreateFunction:cluster=>L.divIcon({className:'arqueo-cluster',html:'<span>'+cluster.getAllChildMarkers().reduce((sum,m)=>sum+(m.options.fichaCount||1),0)+'</span>',iconSize:[42,42]})}):L.layerGroup()).addTo(map);$('cluster-status').textContent=typeof L.markerClusterGroup==='function'?'No se muestran marcadores sin coordenadas verificadas.':'Catálogo disponible sin marcadores.';const refresh=()=>map.invalidateSize({pan:false});requestAnimationFrame(refresh);window.addEventListener('load',refresh,{once:true});if(typeof ResizeObserver!=='undefined'){const observer=new ResizeObserver(refresh);observer.observe($('map'))}return true}
async function start(){const nav=$('nav');$('menu-toggle').addEventListener('click',()=>{const open=nav.classList.toggle('open');$('menu-toggle').setAttribute('aria-expanded',String(open))});nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{nav.classList.remove('open');$('menu-toggle').setAttribute('aria-expanded','false')}));$('close-dialog').addEventListener('click',()=>$('site-dialog').close());$('site-dialog').addEventListener('click',e=>{if(e.target===$('site-dialog'))$('site-dialog').close()});$('cards').addEventListener('click',e=>{const b=e.target.closest('[data-id]');if(b)openRecord(b.dataset.id)});const mapReady=initMap();try{const response=await fetch(dataUrl);if(!response.ok)throw new Error('HTTP '+response.status);const incoming=await response.json();if(!Array.isArray(incoming))throw new Error('Formato inválido');records=incoming.filter(r=>r.id&&r.nombre&&r.fuente).map(r=>({...r,periodo:r.temporalidad||'No determinado',descripcion:`${r.municipio||'Municipio no determinado'} · ${r.temporalidad||'No determinado'}`}));records=await cargarPublicacionesAutorizadas(records);for(const field of ['department','period']){const key=field==='department'?'departamento':'periodo';for(const v of [...new Set(records.map(r=>r[key]))].sort((a,b)=>a.localeCompare(b,'es'))){const option=document.createElement('option');option.value=v;option.textContent=v;$(field).append(option)}}$('cat-prev').addEventListener('click',()=>{catalogPage--;renderCatalog(filtered())});$('cat-next').addEventListener('click',()=>{catalogPage++;renderCatalog(filtered())});['search','period'].forEach(id=>$(id).addEventListener(id==='search'?'input':'change',render));$('municipality').addEventListener('change',()=>{render();drawMunicipalities(true);focusTerritory()});$('department').addEventListener('change',()=>{updateMunicipalities();render();drawMunicipalities();focusTerritory()});updateMunicipalities();$('clear').addEventListener('click',()=>{$('search').value='';$('department').value='';$('period').value='';if($('arqueo-feature'))$('arqueo-feature').value='';updateMunicipalities();render();drawMunicipalities();focusTerritory()});updateMunicipalities();initArchaeology();render();initAnalysis();if(mapReady){await loadDepartments();await loadMunicipalBoundaries();render()}}catch(err){$('results-list').textContent='No se pudo cargar el catálogo documental.';console.error(err)}}document.addEventListener('DOMContentLoaded',start);

const normalize=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
let departmentsLayer;
async function loadDepartments(){const status=$('layer-status');try{const response=await fetch('data/guatemala-departamentos.geojson');if(!response.ok)throw Error('HTTP '+response.status);const data=await response.json();if(data.type!=='FeatureCollection'||data.features.length!==22)throw Error('ADM1 inválido');const names=data.features.map(f=>f.properties.shapeName);if(new Set(names).size!==22||names.some(n=>!n))throw Error('Nombres inválidos');departmentsLayer=L.geoJSON(data,{style:f=>({color:'#476b56',weight:1.4,fillColor:'#9eb69a',fillOpacity:.12}),onEachFeature:(f,l)=>{const name=f.properties.shapeName;l.bindTooltip(escapeText(name));l.on('click',()=>{const select=$('department');const option=[...select.options].find(o=>normalize(o.value)===normalize(name));if(option){select.value=option.value;updateMunicipalities();render();drawMunicipalities();map.fitBounds(l.getBounds(),{padding:[20,20],maxZoom:10})}})}}).addTo(map);departmentsLayer.bringToBack();baseControl.addOverlay(departmentsLayer,'Departamentos (ADM1)');const select=$('department');for(const name of names.sort((a,b)=>a.localeCompare(b,'es'))){if(![...select.options].some(o=>normalize(o.value)===normalize(name))){const option=document.createElement('option');option.value=name;option.textContent=name;select.append(option)}}const sorted=[...select.options].slice(1).sort((a,b)=>a.textContent.localeCompare(b.textContent,'es'));select.append(...sorted);const selected=departmentsLayer.getLayers().find(l=>normalize(l.feature.properties.shapeName)===normalize($('department').value));map.fitBounds(selected?selected.getBounds():departmentsLayer.getBounds(),{padding:[12,12],maxZoom:10});map.attributionControl.addAttribution('Límites: geoBoundaries / OpenStreetMap, Wambacher (ODbL 1.0)');status.textContent='22 departamentos cargados. Selecciona un polígono para filtrar.';}catch(e){status.textContent='No se pudo cargar la capa departamental. El mapa base sigue disponible.';console.error(e)}}

function municipalityOptions(rows,department){const names=new Map();for(const r of rows){const name=String(r.municipio??'').trim();if(normalize(r.departamento)===normalize(department)&&name&&!['sin asignar','no determinado'].includes(normalize(name)))names.set(normalize(name),name)}return [...names.values()].sort((a,b)=>a.localeCompare(b,'es'))}
function updateMunicipalities(){const department=$('department').value,select=$('municipality'),status=$('municipality-status');select.replaceChildren(new Option('Todos los municipios',''));const names=department?municipalityOptions([...records,...municipalFeatures.map(f=>({departamento:f.properties.departamento,municipio:f.properties.municipio}))],department):[];for(const name of names)select.add(new Option(name,name));select.disabled=!department||!names.length;status.textContent=!department?'Selecciona un departamento.':names.length?'Municipios disponibles en la cartografía o catálogo.':'Sin municipios registrados en este departamento.';}

let municipalFeatures=[],municipalLayer;
async function loadMunicipalBoundaries(){const status=$('municipal-layer-status');try{const response=await fetch('data/guatemala-municipios.geojson');if(!response.ok)throw Error('HTTP '+response.status);const data=await response.json();if(data.type!=='FeatureCollection'||!Array.isArray(data.features)||data.features.length!==340)throw Error('Formato municipal inválido');const seen=new Set();const departments=new Set([...$('department').options].map(o=>normalize(o.value)));for(const f of data.features){const p=f.properties||{},key=normalize(p.departamento)+'|'+normalize(p.municipio);if(!p.departamento||!p.municipio||!departments.has(normalize(p.departamento))||seen.has(key)||!['Polygon','MultiPolygon'].includes(f.geometry?.type))throw Error('Municipio inválido o duplicado');seen.add(key)}municipalFeatures=data.features;municipalReferencePoints.clear();municipalLayer=L.geoJSON(null,{style:{color:'#997746',weight:1.5,fillOpacity:.12},onEachFeature:(f,l)=>{l.bindTooltip(escapeText(f.properties.municipio));l.on('click',()=>{const select=$('municipality');const option=[...select.options].find(o=>normalize(o.value)===normalize(f.properties.municipio));if(option){select.value=option.value;render();drawMunicipalities(true);focusTerritory()}})}}).addTo(map);baseControl.addOverlay(municipalLayer,'Municipios (referencia)');updateMunicipalities();drawMunicipalities();status.textContent='340 municipios disponibles; selecciona un departamento.';map.attributionControl.addAttribution('Límites municipales: MINFIN / Mapas-TopoJSON-Guatemala');}catch(e){status.textContent='Capa municipal aún no disponible. El filtro del catálogo sigue funcionando.';console.info(e)}}
function municipalColor(n){return n>=20?'#28563d':n>=10?'#63946b':n>=5?'#a6c7a0':n>=1?'#dce9d9':'#e4e4e4'}
function colorMunicipalities(rows){if(!municipalLayer)return;const counts=new Map();for(const r of rows){if(!r.municipio)continue;const key=normalize(r.departamento)+'|'+normalize(r.municipio);counts.set(key,(counts.get(key)||0)+1)}const m=normalize($('municipality').value);municipalLayer.eachLayer(l=>{const p=l.feature.properties,n=counts.get(normalize(p.departamento)+'|'+normalize(p.municipio))||0,selected=m&&normalize(p.municipio)===m;l.setStyle({color:selected?'#28563d':'#687c68',weight:selected?3:1,fillColor:municipalColor(n),fillOpacity:.65});l.setTooltipContent(escapeText(p.municipio)+' · '+n+' fichas según filtros')});}
function drawMunicipalities(focus=false){if(!municipalLayer)return;const d=normalize($('department').value),m=normalize($('municipality').value);municipalLayer.clearLayers();if(!d)return;municipalLayer.addData(municipalFeatures.filter(f=>normalize(f.properties.departamento)===d));colorMunicipalities(filtered());if(focus&&m)municipalLayer.eachLayer(l=>{if(normalize(l.feature.properties.municipio)===m)map.fitBounds(l.getBounds(),{padding:[20,20],maxZoom:12})});if(markers){markers.clearLayers();drawReferencePoints(filtered())}}

function statsSummary(rows){const group=(key)=>{const counts=new Map();for(const r of rows){const label=key(r);counts.set(label,(counts.get(label)||0)+1)}return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'es'))};const known=v=>!!String(v??'').trim()&&!['no determinado','sin asignar','sin determinar','desconocido','desconocida','indeterminado','indeterminada'].includes(normalize(v));return {total:rows.length,depts:new Set(rows.filter(r=>known(r.departamento)).map(r=>normalize(r.departamento))).size,munis:new Set(rows.filter(r=>known(r.departamento)&&known(r.municipio)).map(r=>JSON.stringify([normalize(r.departamento),normalize(r.municipio)]))).size,dated:rows.filter(r=>known(r.periodo)).length,departments:group(r=>r.departamento||'Sin asignar'),municipalities:group(r=>(r.municipio||'Sin asignar')+' · '+(r.departamento||'Sin asignar')),periods:group(r=>r.periodo||'No determinado')}}
function statsBars(id,groups,total){const el=$(id);el.replaceChildren();if(!total){el.textContent='Sin referencias para los filtros seleccionados.';return}for(const [label,n] of groups){const row=document.createElement('div');row.className='stats-bar-row';const heading=document.createElement('div');heading.className='stats-bar-label';const name=document.createElement('span');name.textContent=label;const count=document.createElement('strong');count.textContent=n+' ('+Math.round(n/total*100)+' %)';heading.append(name,count);const track=document.createElement('div');track.className='stats-track';track.setAttribute('aria-hidden','true');const bar=document.createElement('div');bar.className='stats-fill';bar.style.width=(n/total*100)+'%';track.append(bar);row.append(heading,track);el.append(row)}}
function renderStats(rows){const s=statsSummary(rows);$('stats-total').textContent=s.total;$('stats-depts').textContent=s.depts;$('stats-munis').textContent=s.munis;$('stats-dated').textContent=s.dated;$('stats-scope').textContent=[$('department').value||'Todos los departamentos',$('municipality').value||'Todos los municipios',$('period').value||'Todos los períodos',$('search').value?'Búsqueda: '+$('search').value:''].filter(Boolean).join(' · ');statsBars('stats-dept-chart',s.departments,s.total);statsBars('stats-muni-chart',s.municipalities,s.total);statsBars('stats-period-chart',s.periods,s.total)}

function territories(rows){const options=new Map();for(const r of rows){if(!r.departamento)continue;options.set(JSON.stringify([r.departamento,'']),r.departamento+' (departamento)');if(r.municipio&&normalize(r.municipio)!=='sin asignar')options.set(JSON.stringify([r.departamento,r.municipio]),r.municipio+' · '+r.departamento)}return [...options].sort((a,b)=>a[1].localeCompare(b[1],'es'))}
function territoryRows(rows,key){if(!key)return [];const [d,m]=JSON.parse(key);return rows.filter(r=>normalize(r.departamento)===normalize(d)&&(!m||normalize(r.municipio)===normalize(m)))}
function compareRender(){const out=$('compare-output');out.replaceChildren();const a=$('compare-a'),b=$('compare-b');if(!a.value||!b.value){out.textContent='No hay suficientes territorios disponibles.';return}const x=statsSummary(territoryRows(records,a.value)),y=statsSummary(territoryRows(records,b.value));const labels=[...new Set([...x.periods,...y.periods].map(p=>p[0]))];const table=document.createElement('table');const add=(values,header=false)=>{const tr=document.createElement('tr');for(const v of values){const cell=document.createElement(header?'th':'td');cell.textContent=v;tr.append(cell)}table.append(tr)};add(['Indicador',a.selectedOptions[0].textContent,b.selectedOptions[0].textContent],true);add(['Fichas',x.total,y.total]);add(['Municipios representados',x.munis,y.munis]);add(['Temporalidad determinada',x.dated,y.dated]);out.append(table);const max=Math.max(1,x.total,y.total);for(const label of labels){const row=document.createElement('div');row.className='compare-period';const title=document.createElement('strong');title.textContent=label;row.append(title);for(const [s,letter] of [[x,'A'],[y,'B']]){const n=s.periods.find(p=>p[0]===label)?.[1]||0;const line=document.createElement('div');line.className='compare-line';const text=document.createElement('span');text.textContent=letter+': '+n;const track=document.createElement('div');track.className='stats-track';const bar=document.createElement('div');bar.className='stats-fill compare-'+letter;bar.style.width=(100*n/max)+'%';track.append(bar);line.append(text,track);row.append(line)}out.append(row)}}
function csvCell(v){let s=String(v??'');if(/^[\s\uFEFF]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
function exportCsv(rows){const keys=['id','nombre','departamento','municipio','periodo','precision_geografica'];return '\uFEFF'+[keys.map(csvCell).join(';'),...rows.map(r=>keys.map(k=>csvCell(r[k])).join(';'))].join('\r\n')}
function initAnalysis(){const opts=territories(records);for(const id of ['compare-a','compare-b']){const el=$(id);el.replaceChildren();for(const [v,label] of opts)el.add(new Option(label,v));el.addEventListener('change',compareRender)}if(opts.length>1)$('compare-b').selectedIndex=1;compareRender();$('export-csv').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([exportCsv(filtered())],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='geoarqueo-guatemala.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});$('print-report').addEventListener('click',()=>{$('report-date').textContent='Generado: '+new Date().toLocaleString('es-GT');window.print()})}

function renderFicheSections(r){const root=$('dialog-sections');root.replaceChildren();if(r.publicacion_gestor){if(r.documentacion_gestor)renderDocumentacionGestor(root,r.documentacion_gestor,false);else{const p=document.createElement('p');p.textContent='Se muestran únicamente los campos territoriales autorizados. La documentación adicional aún no está disponible para publicación.';root.append(p);}return;}for(const [title,keys] of [['Antecedentes e historia',['antecedentes','historia']],['Hallazgos arqueológicos',['hallazgos']],['Arquitectura y distribución espacial',['arquitectura','distribucion_espacial']],['Características arqueológicas',['monumentos','juego_pelota','edificios','arte_rupestre','plazas']],['Galería documental',[]],['Referencias bibliográficas',['bibliografia']]]){const d=document.createElement('details');d.className='fiche-section';const summary=document.createElement('summary');summary.textContent=title;d.append(summary);if(title==='Características arqueológicas'){for(const [i,label] of archaeologyLabels.entries()){const p=document.createElement('p');p.textContent=label+': '+(hasFeature(r,i)?'Documentado históricamente':'Sin confirmación positiva en la matriz');d.append(p)}root.append(d);continue}if(title==='Galería documental'){const p=document.createElement('p');p.textContent='Material gráfico del inventario original. Selecciona una imagen para ampliarla. Créditos y derechos de reproducción sujetos a revisión.';d.append(p);fetch('data/galeria-guatemala.json').then(res=>{if(!res.ok)throw Error('inventario');return res.json()}).then(items=>{const matches=items.filter(x=>x.id===r.id);if(!matches.length){p.textContent='No se han incorporado referencias gráficas para esta ficha.';return}for(const item of matches){const q=document.createElement('p');q.textContent='Figura documental · página PDF '+item.pagina_pdf+' · '+(item.credito?'© '+item.credito:'Crédito pendiente de identificar');const figure=document.createElement('figure');figure.style.margin='12px 0';const link=document.createElement('a');link.href=item.archivo;link.target='_blank';link.rel='noopener noreferrer';const img=document.createElement('img');img.src=item.archivo;img.alt='Figura documental de '+r.nombre+' — página '+item.pagina_pdf;img.loading='lazy';img.style.cssText='display:block;max-width:100%;height:auto;margin:auto;border-radius:6px';link.append(img);figure.append(link,q);d.append(figure)}}).catch(()=>{p.textContent='No fue posible cargar las referencias gráficas.'});root.append(d);continue}const values=keys.filter(k=>r[k]);if(!values.length){const p=document.createElement('p');p.textContent=title==='Galería documental'?'Material gráfico pendiente de incorporación y revisión de publicación.':'Información documental pendiente de incorporación.';d.append(p)}else for(const k of values){const p=document.createElement('p');p.textContent=k.replaceAll('_',' ')+': '+r[k];d.append(p)}root.append(d)}if(r.documentacion_gestor)renderDocumentacionGestor(root,r.documentacion_gestor,true)}

function renderDocumentacionGestor(root,d,complementaria){
 const contenedor=document.createElement('div'), campos=d.campos;
 if(complementaria){
  const h=document.createElement('h3');h.textContent='Documentación complementaria autorizada';contenedor.append(h);
 }
 const seccion=(titulo,filas)=>{
  if(!filas.length)return;
  const detalle=document.createElement('details');detalle.className='fiche-section';
  const encabezado=document.createElement('summary');encabezado.textContent=titulo;detalle.append(encabezado);
  for(const [label,valor] of filas){
   const p=document.createElement('p'), fuerte=document.createElement('strong');
   fuerte.textContent=label+': ';p.append(fuerte,document.createTextNode(valor));detalle.append(p);
  }
  contenedor.append(detalle);
 };
 const filas=keys=>keys.filter(k=>Object.hasOwn(campos,k)).map(k=>[camposDocumentales[k],campos[k]]);
 if(complementaria)seccion('Información cronológica y regional',filas(['temporalidad','region','primer_reporte']));
 seccion('Antecedentes e historia',filas(['antecedentes','historia']));
 seccion('Hallazgos arqueológicos',filas(['hallazgos']));
 seccion('Arquitectura y distribución espacial',filas(['arquitectura','distribucion_espacial']));
 seccion('Características arqueológicas',tiposDocumentales.flatMap((k,i)=>Object.hasOwn(d.caracteristicas,k)?[[archaeologyLabels[i],estadosDocumentales[d.caracteristicas[k]]]]:[]));
 seccion('Referencias bibliográficas',[...filas(['bibliografia']),['Referencia de la autorización',d.referencia]]);
 const nota=document.createElement('p');nota.className='muted';nota.textContent='Solo se muestran los campos expresamente autorizados. Los campos omitidos no indican ausencia arqueológica. Esta exportación no incorpora imágenes.';contenedor.append(nota);
 root.append(contenedor);
}

const archaeologyBits=["00000","10000","10000","10010","11100","10000","10000","11100","10110","10100","11100","00000","10000","11010","10000","11000","00000","10100","11100","11010","11100","10100","11110","11000","11000","11100","11100","00000","10100","10001","11100","11100","10000","00000","10000","00000","11100","00000","00000","11000","10100","10000","10000","10000","11100","11000","00000","10000","11000","10010","11000","10100","11010","00000","10100","10000","11100","10000","00000","00000","10000","10000","00000","10100","11100","10000","10100","11000","00000","11100","10100","10000","11000","10100","11000","10000","10000","10100","10000","10001","10000","00000","00000","10100","00000","10000","10000","11000","10110","10000","10100","11000","00000","11000","00000","10100","11000","00000","10000","00000","11000","00000","11100","00000","00000","10000","11010","11100","11100","10000"];
const archaeologyLabels=['Edificios y estructuras','Plazas','Juegos de pelota','Monumentos','Arte rupestre'];
function hasFeature(r,k){if(r.publicacion_gestor)return r.documentacion_gestor?.caracteristicas?.[tiposDocumentales[Number(k)]]==='documentado';const m=/^GT-GUA-F(\d{4})$/.exec(r.id);return !!m&&archaeologyBits[Number(m[1])-1]?.[Number(k)]==='1'}
function initArchaeology(){const label=document.createElement('label');label.textContent='Característica histórica documentada';const select=document.createElement('select');select.id='arqueo-feature';select.add(new Option('Todas las características',''));archaeologyLabels.forEach((v,i)=>select.add(new Option(v,String(i))));label.append(select);label.htmlFor=select.id;$('period').after(label,select);select.addEventListener('change',render);const panel=document.createElement('div');panel.id='arqueo-stats';$('stats-period-chart').after(panel)}
function renderArchaeology(rows){const panel=$('arqueo-stats');if(!panel)return;panel.replaceChildren();const h=document.createElement('h3');h.textContent='Características históricas documentadas';panel.append(h);const note=document.createElement('p');const historicas=rows.filter(r=>!r.publicacion_gestor&&/^GT-GUA-F\d{4}$/.test(r.id));const gestoras=rows.filter(r=>r.publicacion_gestor&&Object.keys(r.documentacion_gestor?.caracteristicas||{}).length>0);note.textContent='Matriz histórica: '+historicas.length+' fichas; características autorizadas por el Gestor: '+gestoras.length+'. Los porcentajes usan todas las fichas filtradas; una característica sin información no se clasifica como ausencia.';panel.append(note);const bars=document.createElement('div');bars.id='arqueo-bars';panel.append(bars);statsBars('arqueo-bars',archaeologyLabels.map((v,i)=>[v,rows.filter(r=>hasFeature(r,i)).length]),rows.length)}
