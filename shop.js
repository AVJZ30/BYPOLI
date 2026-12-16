import {CONFIG} from './config.js';
import {demo,getData} from './db.js?v=5';
import {$,esc,money,stock,photo,safeImage,hex,readStore,writeStore,toast,setupDialogs,showDialog} from './ui.js';
let data={products:[],categories:[]}, category='',favoritesOnly=false,soldLimit=8,detailId='',detailVariant='';
let heroId='',heroUrl='';const failedHeroUrls=new Set();
let favorites=new Set(readStore('bp-favs',[])),cart=readStore('bp-cart',[]);
const find=id=>data.products.find(p=>p.id===id);
const catName=id=>data.categories.find(c=>c.id===id)?.name||'Colección';
const currentVariant=(p,id)=>p?.variants?.find(v=>v.id===id);
const available=p=>p.visible&&stock(p)>0;
function persistCart(){writeStore('bp-cart',cart);}
function swatches(p){return [...new Set(p.variants.filter(v=>stock(p)===0||v.stock>0).map(v=>hex(v.hex)))].slice(0,5).map(c=>'<span class="swatch" style="--tone:'+c+'"></span>').join('');}
function card(p,i){const sold=stock(p)===0;const categoryName=catName(p.category_id);const sizes=[...new Set(p.variants.filter(v=>sold||v.stock>0).map(v=>v.size))];return '<article class="product-card" style="--i:'+i+'"><div class="photo-wrap"><button class="open-product" data-product="'+esc(p.id)+'" aria-label="Ver '+esc(p.name)+'">'+photo(p)+'</button><button class="favorite '+(favorites.has(p.id)?'active':'')+'" data-favorite="'+esc(p.id)+'" aria-label="'+(favorites.has(p.id)?'Quitar de':'Añadir a')+' favoritos" aria-pressed="'+favorites.has(p.id)+'"><span class="bookmark-icon" aria-hidden="true"></span></button>'+(sold?'<span class="sold-label">Agotado</span>':'')+'</div><div class="card-meta"><div><span class="card-category">'+esc(categoryName)+'</span><button class="card-name" data-product="'+esc(p.id)+'">'+esc(p.name)+'</button></div><span class="price">'+money(p.price)+'</span></div><div class="card-sub"><span>'+esc(sizes.join(' · '))+'</span><div class="swatches">'+swatches(p)+'</div></div><button class="card-action" data-product="'+esc(p.id)+'">'+(sold?'Ver detalles':'Elegir prenda')+'<span aria-hidden="true">↗</span></button></article>';}

function menuMarkup(id,label){return '<details class="inline-choice" id="'+id+'Menu"><summary id="'+id+'Summary">'+esc(label)+'</summary><div class="choice-options" id="'+id+'Options" aria-label="'+esc(label)+'"></div></details>';}
function renderInlineChoice(id){
  const select=$(id),menu=$(id+'Menu'),summary=$(id+'Summary'),list=$(id+'Options');if(!select||!menu||!summary||!list)return;
  const chosen=select.selectedOptions[0];summary.textContent=chosen?.textContent||'Seleccionar';
  menu.classList.toggle('choice-disabled',select.disabled);menu.inert=select.disabled;if(select.disabled)menu.open=false;
  list.innerHTML=[...select.options].map(option=>'<button type="button" class="choice-option'+(option.selected?' selected':'')+'" data-choice="'+id+'" data-value="'+esc(option.value)+'" aria-pressed="'+option.selected+'" '+(option.disabled?'disabled':'')+'>'+esc(option.textContent)+'</button>').join('');
}
function syncFeatured(){
  const candidates=data.products.filter(available).map(p=>({p,url:safeImage(p.image_url)})).filter(x=>x.url&&!failedHeroUrls.has(x.url));
  let choice=candidates.find(x=>x.p.id===heroId&&x.url===heroUrl);
  if(!choice&&candidates.length)choice=candidates[Math.floor(Math.random()*candidates.length)];
  const img=$('heroImage'),hero=$('inicio'),button=$('featuredProduct');
  if(!choice){heroId='';heroUrl='';img.hidden=true;img.removeAttribute('src');button.hidden=true;hero.classList.remove('has-product');return;}
  $('featuredName').textContent=choice.p.name;button.dataset.product=choice.p.id;
  img.alt=choice.p.name;
  if(choice.p.id===heroId&&choice.url===heroUrl)return;
  heroId=choice.p.id;heroUrl=choice.url;img.hidden=true;button.hidden=true;hero.classList.remove('has-product');img.src=heroUrl;if(img.complete&&img.naturalWidth>0)showFeatured();
}

function renderFilters(){const sizes=[...new Set(data.products.filter(available).flatMap(p=>p.variants.filter(v=>v.stock>0).map(v=>v.size)))].sort();const selected=$('sizeFilter').value;
$('sizeFilter').innerHTML='<option value="">Todas las tallas</option>'+sizes.map(v=>'<option>'+esc(v)+'</option>').join('');if(sizes.includes(selected))$('sizeFilter').value=selected;
renderInlineChoice('sizeFilter');renderInlineChoice('sort');
if(category&&!data.categories.some(c=>c.id===category))category='';
$('categoryFilters').innerHTML=[{id:'',name:'Todas'},...data.categories].map(c=>'<button class="chip '+(c.id===category?'active':'')+'" data-category="'+esc(c.id)+'" aria-pressed="'+(c.id===category)+'">'+esc(c.name)+'</button>').join('');}
function render(){const q=$('search').value.trim().toLowerCase(),size=$('sizeFilter').value;const filtered=data.products.filter(p=>available(p)&&(!category||p.category_id===category)&&(!q||p.name.toLowerCase().includes(q)||catName(p.category_id).toLowerCase().includes(q))&&(!size||p.variants.some(v=>v.size===size&&v.stock>0))&&(!favoritesOnly||favorites.has(p.id)));
const sort=$('sort').value;if(sort==='low')filtered.sort((a,b)=>a.price-b.price);else if(sort==='high')filtered.sort((a,b)=>b.price-a.price);else filtered.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
$('catalog').innerHTML=filtered.map(card).join('');$('emptyCatalog').hidden=filtered.length>0;$('catalogInfo').textContent=filtered.length+' '+(filtered.length===1?'prenda':'prendas');
const sold=data.products.filter(p=>p.visible&&stock(p)===0&&(!favoritesOnly||favorites.has(p.id)));$('soldCatalog').innerHTML=sold.slice(0,soldLimit).map(card).join('');$('soldEmpty').hidden=!!sold.length;$('showSold').hidden=sold.length<=soldLimit;
renderCart();}
function detail(p,variantId){if(!p)return;detailId=p.id;const inStock=p.variants.filter(v=>v.stock>0);detailVariant=inStock.find(v=>v.id===variantId)?.id||inStock[0]?.id||'';const v=currentVariant(p,detailVariant);const url=safeImage(p.image_url);
$('productDetail').innerHTML='<div class="detail-grid">'+(url?'<img class="detail-photo" id="detailZoom" src="'+esc(url)+'" alt="'+esc(p.name)+'" tabindex="0" role="button" aria-label="Ampliar fotografía">':'<div class="image-placeholder" style="--tone:'+hex(p.variants[0]?.hex)+'"><span>P.</span><small>SIN FOTOGRAFÍA</small></div>')+'<div class="detail-body"><p class="overline">'+esc(catName(p.category_id))+'</p><h2>'+esc(p.name)+'</h2><strong class="price">'+money(p.price)+'</strong><p>'+esc(p.description||'')+'</p><div class="field"><span>Talla y color</span><select id="detailVariant" hidden tabindex="-1" aria-hidden="true" '+(!inStock.length?'disabled':'')+'>'+p.variants.map(v=>'<option value="'+esc(v.id)+'" '+(v.id===detailVariant?'selected ':'')+(v.stock===0?'disabled':'')+'>'+esc(v.size+' · '+v.color)+(v.stock===0?' (agotado)':'')+'</option>').join('')+'</select>'+menuMarkup('detailVariant','Seleccionar talla y color')+'</div><p class="muted" id="detailAvailability">'+(v?v.stock+' unidades disponibles':'Prenda agotada')+'</p><div class="detail-actions"><label class="field">Cantidad<input type="number" id="detailQty" min="1" max="'+(v?.stock||1)+'" value="1" '+(!v?'disabled':'')+'></label><button class="button dark" id="addToCart" '+(!v?'disabled':'')+'>Añadir a mi bolsa ＋</button></div></div></div>';
renderInlineChoice('detailVariant');
$('detailVariant').addEventListener('change',()=>detail(p,$('detailVariant').value));
$('addToCart').addEventListener('click',()=>{const qty=Number($('detailQty').value);if(addCart(p.id,detailVariant,qty)){$('productDialog').close();toast('Agregado a tu bolsa.');}});
const zoom=$('detailZoom');if(zoom){const open=()=>{$('zoomImage').src=url;showDialog($('imageDialog'));};zoom.addEventListener('click',open);zoom.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});}
showDialog($('productDialog'));}
function addCart(id,variantId,qty){const p=find(id),v=currentVariant(p,variantId);if(!p||!v||!available(p)||!Number.isInteger(qty)||qty<1){toast('Selecciona una cantidad válida.');return false;}let item=cart.find(x=>x.id===id&&x.variant===variantId);if((item?.qty||0)+qty>v.stock){toast('No hay suficientes unidades disponibles.');return false;}if(item)item.qty+=qty;else cart.push({id,variant:variantId,qty});persistCart();renderCart();return true;}
function renderCart(){let total=0,count=0;const rows=cart.map((item,i)=>{const p=find(item.id),v=currentVariant(p,item.variant);const valid=!!p&&!!v&&p.visible&&v.stock>=item.qty&&item.qty>0;count+=item.qty;if(valid)total+=p.price*item.qty;
return '<div class="cart-line">'+(p?photo(p,'mini-image'):'<div class="image-placeholder mini-image">P.</div>')+'<div><strong>'+esc(p?.name||'Prenda no disponible')+'</strong><small>'+esc(v?v.size+' · '+v.color:'Variante no disponible')+'</small><small>'+(!valid?'Cantidad no disponible':money(p.price*item.qty))+'</small><div class="qty"><button data-adjust="'+i+'" data-delta="-1" aria-label="Reducir cantidad">−</button><span>'+item.qty+'</span><button data-adjust="'+i+'" data-delta="1" aria-label="Aumentar cantidad" '+(!p||!v||item.qty>=v.stock?'disabled':'')+'>+</button></div></div><button data-remove="'+i+'" class="remove" aria-label="Quitar prenda">×</button></div>';}).join('');
$('cartItems').innerHTML=rows||'<p class="empty">Tu bolsa está vacía.</p>';$('cartTotal').textContent=money(total);$('cartCount').textContent=count;$('mobileCount').textContent=count;
$('checkout').disabled=!cart.length||cart.some(item=>{const p=find(item.id),v=currentVariant(p,item.variant);return !p||!v||!p.visible||v.stock<item.qty||item.qty<1;});
$('checkoutNote').textContent=demo?'Vista previa: puedes copiar un pedido de ejemplo. No se enviará a una tienda real.':'Agregar a la bolsa no reserva las prendas; la disponibilidad debe confirmarse.';
$('checkout').textContent=demo||!CONFIG.whatsappNumber?'Copiar pedido':'Pedir por WhatsApp ↗';
}
async function checkout(){try{const fresh=await getData();data=fresh;renderCart();if($('checkout').disabled){toast('Revisa el stock antes de continuar.');return;}const lines=cart.map(item=>{const p=find(item.id),v=currentVariant(p,item.variant);return p.name+' · '+v.size+' · '+v.color+' × '+item.qty+' — '+money(p.price*item.qty)+(safeImage(p.image_url)&&!p.image_url.startsWith('data:')?'\nFoto: '+safeImage(p.image_url):'');});
const total=cart.reduce((sum,item)=>sum+find(item.id).price*item.qty,0);
const msg=(demo?'Pedido de ejemplo — BY POLI (vista previa)':'Hola, BY POLI. Quisiera consultar estas prendas:')+'\n\n'+lines.join('\n\n')+'\n\nTotal estimado: '+money(total);
if(!demo&&/^\d{8,15}$/.test(CONFIG.whatsappNumber)){location.href='https://wa.me/'+CONFIG.whatsappNumber+'?text='+encodeURIComponent(msg);}else{try{await navigator.clipboard.writeText(msg);toast('Pedido copiado.');}catch{window.prompt('Copia tu pedido:',msg);}}
}catch{toast('No pudimos verificar el inventario. Intenta nuevamente.');}}
let lastSignature='',loading=false;
async function refresh(){if(loading)return;loading=true;try{const next=await getData();const signature=JSON.stringify(next);if(signature!==lastSignature){data=next;lastSignature=signature;syncFeatured();renderFilters();render();if($('productDialog').open){const p=find(detailId);if(!p||!p.visible)$('productDialog').close();else detail(p,detailVariant);}}$('catalogError').hidden=true;}catch(e){$('catalogError').textContent='No pudimos cargar la colección. Intenta nuevamente.';$('catalogError').hidden=false;$('catalogInfo').textContent='Sin conexión';}finally{loading=false;}}
$('year').textContent=new Date().getFullYear();$('demoNotice').hidden=!demo;setupDialogs();
function showFeatured(){const img=$('heroImage');if(heroUrl&&img.getAttribute('src')===heroUrl&&img.naturalWidth>0){img.hidden=false;$('inicio').classList.add('has-product');$('featuredProduct').hidden=false;}}
$('heroImage').addEventListener('load',showFeatured);
$('heroImage').addEventListener('error',()=>{if(heroUrl)failedHeroUrls.add(heroUrl);heroId='';heroUrl='';syncFeatured();});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
if(b.dataset.choice){const select=$(b.dataset.choice),menu=$(b.dataset.choice+'Menu');if(!select||!menu||b.disabled||select.disabled)return;select.value=b.dataset.value;menu.open=false;renderInlineChoice(b.dataset.choice);select.dispatchEvent(new Event('change',{bubbles:true}));$(b.dataset.choice+'Summary')?.focus({preventScroll:true});return;}
if('category'in b.dataset){category=b.dataset.category;renderFilters();render();}
if(b.dataset.product){const p=find(b.dataset.product);if(p)detail(p);}
if(b.dataset.favorite){const id=b.dataset.favorite;favorites.has(id)?favorites.delete(id):favorites.add(id);writeStore('bp-favs',[...favorites]);render();}
if('remove'in b.dataset){cart.splice(Number(b.dataset.remove),1);persistCart();renderCart();}
if('adjust'in b.dataset){const i=Number(b.dataset.adjust),item=cart[i];if(!item)return;const delta=Number(b.dataset.delta);if(delta>0){addCart(item.id,item.variant,1);}else {item.qty--;if(!item.qty)cart.splice(i,1);persistCart();renderCart();}}
});
$('favoriteToggle').addEventListener('click',()=>{favoritesOnly=!favoritesOnly;$('favoriteToggle').setAttribute('aria-pressed',favoritesOnly);render();$('coleccion').scrollIntoView({behavior:'smooth'});});
['search','sizeFilter','sort'].forEach(id=>$(id).addEventListener(id==='search'?'input':'change',render));
$('clearFilters').addEventListener('click',()=>{category='';favoritesOnly=false;$('favoriteToggle').setAttribute('aria-pressed','false');$('search').value='';$('sizeFilter').value='';$('sort').value='recent';renderFilters();render();});

$('showSold').addEventListener('click',()=>{soldLimit+=8;render();});
['cartOpen','mobileCart'].forEach(id=>$(id).addEventListener('click',()=>{renderCart();showDialog($('cartDialog'));}));
$('checkout').addEventListener('click',checkout);
renderInlineChoice('sizeFilter');renderInlineChoice('sort');renderCart();refresh();setInterval(()=>{if(!document.hidden)refresh();},CONFIG.refreshMs);window.addEventListener('focus',refresh);window.addEventListener('storage',()=>{favorites=new Set(readStore('bp-favs',[]));cart=readStore('bp-cart',[]);refresh();render();});
