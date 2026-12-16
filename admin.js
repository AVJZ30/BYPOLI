import {authMessage,demo,getData,authorized,login,logout,saveProduct,deleteProduct,setVisible,saveCategory,deleteCategory,recordSale,deleteSale,uploadImage} from './db.js?v=5';
import {CONFIG} from './config.js';
import {$,esc,money,stock,photo,safeImage,hex,toast,formatDate,setupDialogs,showDialog} from './ui.js';
let data={products:[],categories:[],sales:[]},tab='overview',image='',variants=[],busy=false,previewToken=0;
const find=id=>data.products.find(p=>p.id===id),catName=id=>data.categories.find(c=>c.id===id)?.name||'Sin categoría';
const btn=(action,id,label,kind='outline')=>'<button class="button '+kind+'" type="button" data-action="'+action+'" data-id="'+esc(id)+'">'+label+'</button>';
const options=(arr,first='')=>(first?'<option value="">'+esc(first)+'</option>':'')+arr.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('');
function chooseTab(id){const el=$(id);if(!el?.classList.contains('admin-view'))return;tab=id;document.querySelectorAll('.admin-view').forEach(s=>s.hidden=s.id!==id);document.querySelectorAll('.admin-nav button').forEach(b=>{if(b.dataset.tab===id)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});if(id==='sales')renderSale();window.scrollTo({top:0,behavior:'instant'});}
function error(err){$('adminError').textContent=err.message||String(err);$('adminError').hidden=false;}
async function action(fn,message){if(busy)return false;busy=true;$('adminError').hidden=true;try{await fn();await refresh();toast(message);return true;}catch(e){error(e);toast('No se pudo completar.');return false;}finally{busy=false;}}
function empty(text){return '<p class="empty">'+esc(text)+'</p>';}
function listProduct(p,actions=''){const n=stock(p),status=!p.visible?'hidden':n?'available':'sold';return '<div class="list-row">'+photo(p,'mini-image')+'<div class="row-info"><strong>'+esc(p.name)+'</strong><small>'+esc(catName(p.category_id))+' · '+esc([...new Set(p.variants.map(v=>v.size))].join(' / '))+' · '+n+' ud.</small><small>'+money(p.price)+'</small></div><span class="status '+status+'">'+(!p.visible?'Oculta':n?'Disponible':'Agotada')+'</span>'+(actions?'<div class="row-actions">'+actions+'</div>':'')+'</div>';}
function saleRow(s,actions=false){return '<div class="list-row"><div class="row-info"><strong>'+esc(s.product_name)+'</strong><small>'+esc(s.size+' · '+s.color)+' · '+s.quantity+' ud. · '+esc(formatDate(s.created_at))+'</small></div><span class="mini-price">'+money(s.quantity*s.unit_price)+'</span>'+(actions?'<div class="row-actions">'+btn('delete-sale',s.id,'Eliminar','danger')+'</div>':'')+'</div>';}
function renderDashboard(){const available=data.products.filter(p=>p.visible&&stock(p)>0);const count=data.products.reduce((s,p)=>s+stock(p),0);const revenue=data.sales.reduce((s,p)=>s+Number(p.quantity)*Number(p.unit_price),0);const units=data.sales.reduce((s,p)=>s+Number(p.quantity),0);
$('stats').innerHTML=[['Prendas activas',available.length,'Visibles y con stock'],['Unidades en inventario',count,'Todas las variantes'],['Unidades vendidas',units,'Ventas registradas'],['Ingresos registrados',money(revenue),'Total histórico']].map(([label,value,note])=>'<div class="stat"><small>'+label+'</small><strong>'+value+'</strong><span class="stat-caption">'+note+'</span></div>').join('');
$('lowStock').innerHTML=data.products.filter(p=>stock(p)>0&&stock(p)<=3).sort((a,b)=>stock(a)-stock(b)).slice(0,6).map(p=>listProduct(p,btn('share',p.id,'Compartir')+btn('edit',p.id,'Editar'))).join('')||empty('No hay prendas con stock bajo.');
$('recentSales').innerHTML=data.sales.slice(0,5).map(s=>saleRow(s)).join('')||empty('Aún no registras ventas.');
}
function renderCatalog(){const search=$('adminSearch').value.trim().toLowerCase(),c=$('adminCategory').value,size=$('adminSize').value,s=$('adminStatus').value;
$('adminProducts').innerHTML=data.products.filter(p=>(!search||p.name.toLowerCase().includes(search))&&(!c||p.category_id===c)&&(!size||p.variants.some(v=>v.size===size))&&(!s||(s==='hidden'?!p.visible:s==='sold'?stock(p)===0:p.visible&&stock(p)>0))).map(p=>listProduct(p,btn('share',p.id,'Compartir')+btn('edit',p.id,'Editar')+btn('visibility',p.id,p.visible?'Ocultar':'Publicar')+btn('delete-product',p.id,'Eliminar','danger'))).join('')||empty('No hay prendas que coincidan.');}
function renderCategories(){const selected=$('category').value,filter=$('adminCategory').value,filterSize=$('adminSize').value;
$('category').innerHTML=options(data.categories,'Seleccionar categoría');$('adminCategory').innerHTML=options(data.categories,'Todas');if(data.categories.some(c=>c.id===selected))$('category').value=selected;if(data.categories.some(c=>c.id===filter))$('adminCategory').value=filter;
const sizes=[...new Set(data.products.flatMap(p=>p.variants.map(v=>v.size)))].sort();$('adminSize').innerHTML=options(sizes.map(s=>({id:s,name:s})),'Todas');if(sizes.includes(filterSize))$('adminSize').value=filterSize;
$('categoryList').innerHTML=data.categories.map(c=>'<div class="list-row"><div class="row-info"><strong>'+esc(c.name)+'</strong><small>'+data.products.filter(p=>p.category_id===c.id).length+' prendas</small></div><div class="row-actions">'+btn('rename-category',c.id,'Renombrar')+btn('delete-category',c.id,'Eliminar','danger')+'</div></div>').join('')||empty('Agrega tu primera categoría.');}
function renderHistory(){$('salesHistory').innerHTML=data.sales.map(s=>saleRow(s,true)).join('')||empty('Todavía no hay ventas.');$('soldAdmin').innerHTML=data.products.filter(p=>stock(p)===0).map(p=>listProduct(p,btn('share',p.id,'Compartir')+btn('edit',p.id,'Reponer')+btn('delete-product',p.id,'Eliminar','danger'))).join('')||empty('No hay prendas agotadas.');}
function renderSale(){const selected=$('saleProduct').value,previousVariant=$('saleVariant').value;const products=data.products.filter(p=>stock(p)>0);$('saleProduct').innerHTML=options(products.map(p=>({id:p.id,name:p.name+' · '+money(p.price)})),'Seleccionar prenda');if(products.some(p=>p.id===selected))$('saleProduct').value=selected;renderSaleVariants(previousVariant);}
function renderSaleVariants(previous=''){const p=find($('saleProduct').value),v=p?.variants.filter(x=>x.stock>0)||[];$('saleVariant').innerHTML=options(v.map(x=>({id:x.id,name:x.size+' · '+x.color+' ('+x.stock+' ud.)'})),'Seleccionar variante');if(v.some(x=>x.id===previous))$('saleVariant').value=previous;else if(v.length===1)$('saleVariant').value=v[0].id;$('salePrice').value=p?.price||'';$('salePreview').innerHTML=p?photo(p,'sale-photo')+'<strong>'+esc(p.name)+'</strong><small>'+stock(p)+' unidades totales</small>':'<p>Selecciona una prenda del inventario.</p>';updateSaleTotal();}
function updateSaleTotal(){const p=find($('saleProduct').value),v=p?.variants.find(v=>v.id===$('saleVariant').value),q=Number($('saleQty').value),price=Number($('salePrice').value);$('saleQty').max=v?.stock||1;$('saleTotal').textContent=v?'Disponibles: '+v.stock+' · Total: '+money(q*price):'Selecciona una variante.';$('saveSale').disabled=!v||q<1||!Number.isInteger(q)||q>v.stock||price<=0||price>100000;}
async function refresh(){data=await getData(true);renderCategories();renderCatalog();renderDashboard();renderHistory();if(tab==='sales')renderSale();}
function renderImage(){const url=safeImage($('imageUrl').value||image);$('imagePreview').innerHTML=url?'<img src="'+esc(url)+'" alt="Vista previa de la fotografía">':'<span>Vista de la prenda</span>';}
const newVariant=()=>({id:crypto.randomUUID(),size:'',color:'',hex:'#b2a994',stock:1});
function renderVariants(){$('variants').innerHTML=variants.map((v,i)=>'<div class="variant" data-index="'+i+'"><label class="field">Talla<input data-field="size" maxlength="25" required value="'+esc(v.size)+'" placeholder="M"></label><label class="field">Color<input data-field="color" maxlength="40" required value="'+esc(v.color)+'" placeholder="Oliva"></label><label class="field">Tono<input data-field="hex" aria-label="Tono del color" type="color" value="'+hex(v.hex)+'"></label><label class="field">Unidades<input data-field="stock" type="number" min="0" max="999999" step="1" required value="'+v.stock+'"></label><button class="remove" type="button" data-remove-variant="'+i+'" aria-label="Eliminar variante">×</button></div>').join('');variantCount();}
function variantCount(){$('variantTotal').textContent='Total en inventario: '+variants.reduce((a,v)=>a+Number(v.stock||0),0)+' unidades.';}
function resetEditor(){previewToken++;$('productForm').reset();$('productId').value='';$('editorTitle').innerHTML='Nueva prenda<span>.</span>';image='';variants=[newVariant()];$('imageUrl').value='';renderImage();renderVariants();}
function editProduct(id){const p=find(id);if(!p)return;resetEditor();$('productId').value=p.id;$('editorTitle').innerHTML='Editar prenda<span>.</span>';$('name').value=p.name;$('category').value=p.category_id;$('price').value=p.price;$('description').value=p.description||'';$('visible').checked=p.visible;image=p.image_url||'';if(image.startsWith('https://'))$('imageUrl').value=image;variants=p.variants.map(v=>({...v}));renderVariants();renderImage();chooseTab('editor');}
$('imageFile').addEventListener('change',()=>{const file=$('imageFile').files[0];if(!file){renderImage();return;}const token=++previewToken;const r=new FileReader();r.onload=()=>{if(token!==previewToken)return;$('imagePreview').innerHTML='<img src="'+esc(r.result)+'" alt="Vista previa de la nueva fotografía">';};r.readAsDataURL(file);});
$('imageUrl').addEventListener('input',()=>{if($('imageUrl').value){$('imageFile').value='';previewToken++;}renderImage();});
$('addVariant').addEventListener('click',()=>{if(variants.length>=60){toast('Máximo 60 variantes.');return;}variants.push(newVariant());renderVariants();});
$('variants').addEventListener('input',e=>{const f=e.target.dataset.field,i=Number(e.target.closest('.variant')?.dataset.index);if(f&&variants[i]){variants[i][f]=f==='stock'?Number(e.target.value):e.target.value;variantCount();}});
$('variants').addEventListener('click',e=>{const b=e.target.closest('[data-remove-variant]');if(b){if(variants.length===1){toast('Debe existir al menos una variante.');return;}variants.splice(Number(b.dataset.removeVariant),1);renderVariants();}});
$('resetForm').addEventListener('click',resetEditor);
$('productForm').addEventListener('submit',async e=>{e.preventDefault();const id=$('productId').value;const file=$('imageFile').files[0];const p={name:$('name').value.trim(),category_id:$('category').value,price:Number($('price').value),description:$('description').value.trim(),image_url:$('imageUrl').value.trim()||image,visible:$('visible').checked,variants:variants.map(v=>({...v,size:v.size.trim(),color:v.color.trim()}))};
if(p.image_url&&!safeImage(p.image_url)){toast('Usa una URL de imagen HTTPS válida.');return;}if(await action(async()=>{if(file)p.image_url=await uploadImage(file);await saveProduct(p,id||null);},id?'Prenda actualizada.':'Prenda guardada.')){resetEditor();chooseTab('catalog');}});
$('categoryForm').addEventListener('submit',async e=>{e.preventDefault();if(await action(()=>saveCategory($('categoryName').value),'Categoría creada.'))$('categoryForm').reset();});
$('saleProduct').addEventListener('change',()=>renderSaleVariants());['saleQty','salePrice','saleVariant'].forEach(id=>$(id).addEventListener('input',updateSaleTotal));
$('saleForm').addEventListener('submit',async e=>{e.preventDefault();if(await action(()=>recordSale($('saleProduct').value,$('saleVariant').value,Number($('saleQty').value),Number($('salePrice').value)),'Venta registrada. Stock actualizado.')){$('saleForm').reset();renderSale();chooseTab('history');}});
['adminSearch','adminCategory','adminSize','adminStatus'].forEach(id=>$(id).addEventListener(id==='adminSearch'?'input':'change',renderCatalog));
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.tab){if(b.dataset.tab==='editor')resetEditor();chooseTab(b.dataset.tab);return;}const id=b.dataset.id,act=b.dataset.action;if(!act||busy)return;
if(act==='edit'){editProduct(id);}
if(act==='share'){openShare(id);}
if(act==='visibility'){const p=find(id);if(p)await action(()=>setVisible(id,!p.visible),p.visible?'Prenda oculta.':'Prenda publicada.');}
if(act==='delete-product'&&confirm('¿Eliminar esta prenda? Se conservará el historial de ventas.'))await action(()=>deleteProduct(id),'Prenda eliminada.');
if(act==='delete-sale'&&confirm('¿Eliminar este registro? No se devolverán las unidades al inventario.'))await action(()=>deleteSale(id),'Registro eliminado.');
if(act==='rename-category'){const c=data.categories.find(c=>c.id===id),name=prompt('Nuevo nombre',c?.name||'');if(name?.trim())await action(()=>saveCategory(name,id),'Categoría actualizada.');}
if(act==='delete-category'&&confirm('¿Eliminar la categoría? Debe estar vacía.'))await action(()=>deleteCategory(id),'Categoría eliminada.');
});

// Prepare the photo before the actual share click, so the native share sheet has user activation.
let shareProduct=null,shareFile=null,shareToken=0,shareObjectUrl='';
function shareContent(p,color){
  const base=new URL('./',location.href);const productUrl=new URL(base);
  if(p.visible){productUrl.searchParams.set('product',p.id);if(color)productUrl.searchParams.set('color',color);}
  productUrl.hash='coleccion';
  const inquiry='Hola, ¿tienes disponible '+p.name+(color?' en color '+color:'')+'?';
  const contact=/^\d{8,15}$/.test(CONFIG.whatsappNumber)?'https://wa.me/'+CONFIG.whatsappNumber+'?text='+encodeURIComponent(inquiry):'';
  const text='*BY POLI — Moda con amor*\n\n*'+p.name+'*\n'+(color?'Color: '+color+'\n':'')+'Precio: '+money(p.price)+'\n'+(stock(p)===0?'Consulta disponibilidad.\n':'')+'\nVer en la tienda: '+productUrl.href+(contact?'\n\nConsulta o pide esta prenda: '+contact:'');
  return {text,productUrl:productUrl.href,contact};
}
function updateShare(){
  if(!shareProduct)return;
  const content=shareContent(shareProduct,$('shareColor').value);
  $('shareMessage').value=content.text;
  const url=safeImage(shareProduct.image_url);
  const extra=url&&!url.startsWith('data:')?'\n\nFoto: '+url:'';
  $('shareWhatsApp').href='https://api.whatsapp.com/send?text='+encodeURIComponent(content.text+extra);
  $('shareNative').disabled=!shareFile;
  $('shareCopy').disabled=false;
}
function releaseShareFile(){if(shareObjectUrl)URL.revokeObjectURL(shareObjectUrl);shareObjectUrl='';shareFile=null;}
async function openShare(id){
  const p=find(id);if(!p)return;const token=++shareToken;releaseShareFile();shareProduct=p;
  $('shareProductName').textContent=p.name;$('sharePreview').innerHTML=photo(p,'share-image');
  const colors=[...new Set(p.variants.map(v=>v.color).filter(Boolean))];
  $('shareColor').innerHTML=colors.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')||'<option value="">Sin color</option>';
  const first=p.variants.find(v=>v.stock>0)?.color;if(first)$('shareColor').value=first;
  $('shareNative').hidden=true;$('shareDownload').hidden=true;$('shareStatus').textContent='Preparando fotografía…';
  updateShare();showDialog($('shareDialog'));
  const url=safeImage(p.image_url);
  if(!url){$('shareStatus').textContent='Esta prenda no tiene fotografía. Puedes compartir el mensaje.';return;}
  try{
    const response=await fetch(url,{credentials:'omit'});if(!response.ok)throw Error('imagen no disponible');
    const blob=await response.blob();if(!/^image\/(jpeg|png|webp)$/i.test(blob.type)||!blob.size)throw Error('formato no compatible');
    if(token!==shareToken)return;
    const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[blob.type.toLowerCase()];
    const filename=(p.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60)||'prenda')+'.'+ext;
    shareFile=new File([blob],filename,{type:blob.type});shareObjectUrl=URL.createObjectURL(shareFile);
    $('shareDownload').href=shareObjectUrl;$('shareDownload').download=filename;$('shareDownload').hidden=false;
    let supported=false;try{supported=!!(navigator.share&&navigator.canShare?.({files:[shareFile]}));}catch{}
    $('shareNative').hidden=!supported;
    $('shareStatus').textContent=supported?'Comparte la fotografía y el mensaje; selecciona WhatsApp.':'Este navegador no permite adjuntar fotos directamente. Descarga la foto y comparte el mensaje por WhatsApp.';
    updateShare();
  }catch(e){if(token!==shareToken)return;$('shareStatus').textContent='No fue posible adjuntar la fotografía. El mensaje incluye su enlace para compartirla.';}
}
$('shareColor').addEventListener('change',updateShare);
$('shareNative').addEventListener('click',async()=>{
  if(!shareFile||!shareProduct)return;
  const {text}=shareContent(shareProduct,$('shareColor').value);
  try{await navigator.share({files:[shareFile],title:'BY POLI · '+shareProduct.name,text});}
  catch(e){if(e.name!=='AbortError')$('shareStatus').textContent='No se pudo adjuntar la foto. Descárgala y usa Compartir mensaje por WhatsApp.';}
});
$('shareCopy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('shareMessage').value);$('shareStatus').textContent='Mensaje copiado.';}catch{$('shareMessage').focus();$('shareMessage').select();$('shareStatus').textContent='Selecciona y copia el mensaje.';}});
$('shareDialog').addEventListener('close',()=>{shareToken++;releaseShareFile();shareProduct=null;});
setupDialogs();

$('loginForm').addEventListener('submit',async e=>{e.preventDefault();const button=e.currentTarget.querySelector('button');button.disabled=true;$('loginError').textContent='';try{await login($('email').value.trim(),$('password').value);$('password').value='';await showWorkspace();}catch(e){$('loginError').textContent=authMessage(e);}finally{button.disabled=false;}});
$('logout').addEventListener('click',async()=>{try{await logout();$('workspace').hidden=true;$('logout').hidden=true;$('login').hidden=false;}catch(e){error(e);}});
async function showWorkspace(){await refresh();resetEditor();$('login').hidden=true;$('workspace').hidden=false;$('logout').hidden=demo;$('adminNotice').hidden=!demo;$('connection').hidden=!demo;$('connection').textContent=demo?'● Demostración local':'';chooseTab('overview');}
(async()=>{try{if(await authorized())await showWorkspace();else $('login').hidden=false;}catch(e){$('login').hidden=false;$('loginError').textContent=authMessage(e);}})();
window.addEventListener('storage',()=>{if(demo&&!busy&&!$('workspace').hidden)refresh().catch(error);});
