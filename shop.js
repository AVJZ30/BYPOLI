import {CONFIG} from './config.js';
import {demo,getData} from './db.js?v=5';
import {$,esc,money,stock,photo,safeImage,hex,readStore,writeStore,toast,setupDialogs,showDialog} from './ui.js';
let data={products:[],categories:[]}, category='',favoritesOnly=false,soldLimit=8,detailId='',detailVariant='';
let heroId='',heroUrl='',heroSuppressed=false;const failedHeroUrls=new Set();let initialReady=false;
let favorites=new Set(readStore('bp-favs',[])),cart=readStore('bp-cart',[]);
const find=id=>data.products.find(p=>p.id===id);
const catName=id=>data.categories.find(c=>c.id===id)?.name||'Colección';
const currentVariant=(p,id)=>p?.variants?.find(v=>v.id===id);
const available=p=>p.visible&&stock(p)>0;
function persistCart(){writeStore('bp-cart',cart);}
function swatches(p){return [...new Set(p.variants.filter(v=>stock(p)===0||v.stock>0).map(v=>hex(v.hex)))].slice(0,5).map(c=>'<span class="swatch" style="--tone:'+c+'"></span>').join('');}
function card(p,i){const sold=stock(p)===0;const categoryName=catName(p.category_id);const sizes=[...new Set(p.variants.filter(v=>sold||v.stock>0).map(v=>v.size))];return '<article class="product-card" data-card-id="'+esc(p.id)+'" style="--i:'+i+'"><div class="photo-wrap"><button class="open-product" data-product="'+esc(p.id)+'" aria-label="Ver '+esc(p.name)+'">'+photo(p)+'</button><button class="favorite '+(favorites.has(p.id)?'active':'')+'" data-favorite="'+esc(p.id)+'" aria-label="'+(favorites.has(p.id)?'Quitar de':'Añadir a')+' favoritos" aria-pressed="'+favorites.has(p.id)+'"><span class="bookmark-icon" aria-hidden="true"></span></button>'+(sold?'<span class="sold-label">Agotado</span>':'')+'</div><div class="card-meta"><div><span class="card-category">'+esc(categoryName)+'</span><button class="card-name" data-product="'+esc(p.id)+'">'+esc(p.name)+'</button></div><span class="price">'+money(p.price)+'</span></div><div class="card-sub"><span>'+esc(sizes.join(' · '))+'</span><div class="swatches">'+swatches(p)+'</div></div><button class="card-action" data-product="'+esc(p.id)+'">'+(sold?'Ver detalles':'Elegir prenda')+'</button></article>';}

function menuMarkup(id,label){return '<details class="inline-choice" id="'+id+'Menu"><summary id="'+id+'Summary">'+esc(label)+'</summary><div class="choice-options" id="'+id+'Options" aria-label="'+esc(label)+'"></div></details>';}
function renderInlineChoice(id){
  const select=$(id),menu=$(id+'Menu'),summary=$(id+'Summary'),list=$(id+'Options');if(!select||!menu||!summary||!list)return;
  const chosen=select.selectedOptions[0];summary.textContent=chosen?.textContent||'Seleccionar';
  menu.classList.toggle('choice-disabled',select.disabled);menu.inert=select.disabled;if(select.disabled)menu.open=false;
  list.innerHTML=[...select.options].map(option=>'<button type="button" class="choice-option'+(option.selected?' selected':'')+'" data-choice="'+id+'" data-value="'+esc(option.value)+'" aria-pressed="'+option.selected+'" '+(option.disabled?'disabled':'')+'>'+esc(option.textContent)+'</button>').join('');
}
function syncFeatured(){
  if(heroSuppressed)return;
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

function syncFavoriteButton(el,id){const button=el.querySelector('[data-favorite]');if(!button)return;const active=favorites.has(id);button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));button.setAttribute('aria-label',(active?'Quitar de':'Añadir a')+' favoritos');}
function syncGrid(container,products){
  const existing=new Map([...container.children].map(el=>[el.dataset.cardId,el]));
  const wanted=new Set(products.map(p=>String(p.id)));
  for(const el of [...container.children])if(!wanted.has(el.dataset.cardId))el.remove();
  for(let i=0;i<products.length;i++){
    const p=products[i],id=String(p.id),signature=JSON.stringify([p,catName(p.category_id)]);
    let el=existing.get(id);
    if(!el||el.dataset.signature!==signature){
      const template=document.createElement('template');template.innerHTML=card(p,i);const next=template.content.firstElementChild;
      next.dataset.cardId=id;next.dataset.signature=signature;
      if(el&&el.isConnected)el.replaceWith(next);el=next;
    }
    syncFavoriteButton(el,id);
    if(container.children[i]!==el)container.insertBefore(el,container.children[i]||null);
  }
}

function render(){const q=$('search').value.trim().toLowerCase(),size=$('sizeFilter').value;const filtered=data.products.filter(p=>available(p)&&(!category||p.category_id===category)&&(!q||p.name.toLowerCase().includes(q)||catName(p.category_id).toLowerCase().includes(q))&&(!size||p.variants.some(v=>v.size===size&&v.stock>0))&&(!favoritesOnly||favorites.has(p.id)));
const sort=$('sort').value;if(sort==='low')filtered.sort((a,b)=>a.price-b.price);else if(sort==='high')filtered.sort((a,b)=>b.price-a.price);else filtered.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
syncGrid($('catalog'),filtered);$('emptyCatalog').hidden=filtered.length>0;$('catalogInfo').textContent=filtered.length+' '+(filtered.length===1?'prenda':'prendas');
const sold=data.products.filter(p=>p.visible&&stock(p)===0&&(!favoritesOnly||favorites.has(p.id)));syncGrid($('soldCatalog'),sold.slice(0,soldLimit));$('soldEmpty').hidden=!!sold.length;$('showSold').hidden=sold.length<=soldLimit;
renderCart();}
function detail(p,variantId){if(!p)return;detailId=p.id;const inStock=p.variants.filter(v=>v.stock>0);detailVariant=inStock.find(v=>v.id===variantId)?.id||inStock[0]?.id||'';const v=currentVariant(p,detailVariant);const url=safeImage(p.image_url);
$('productDetail').innerHTML='<div class="detail-grid">'+(url?'<img class="detail-photo" id="detailZoom" src="'+esc(url)+'" alt="'+esc(p.name)+'" tabindex="0" role="button" aria-label="Ampliar fotografía">':'<div class="image-placeholder" style="--tone:'+hex(p.variants[0]?.hex)+'"><span>P.</span><small>SIN FOTOGRAFÍA</small></div>')+'<div class="detail-body"><p class="overline">'+esc(catName(p.category_id))+'</p><h2>'+esc(p.name)+'</h2><strong class="price">'+money(p.price)+'</strong><p>'+esc(p.description||'')+'</p><div class="field"><span>Talla y color</span><select id="detailVariant" hidden tabindex="-1" aria-hidden="true" '+(!inStock.length?'disabled':'')+'>'+p.variants.map(v=>'<option value="'+esc(v.id)+'" '+(v.id===detailVariant?'selected ':'')+(v.stock===0?'disabled':'')+'>'+esc(v.size+' · '+v.color)+(v.stock===0?' (agotado)':'')+'</option>').join('')+'</select>'+menuMarkup('detailVariant','Seleccionar talla y color')+'</div><p class="muted" id="detailAvailability">'+(v?v.stock+' unidades disponibles':'Prenda agotada')+'</p><div class="detail-actions"><label class="field">Cantidad<input type="number" id="detailQty" min="1" max="'+(v?.stock||1)+'" value="1" '+(!v?'disabled':'')+'></label><button class="button dark" id="addToCart" '+(!v?'disabled':'')+'>Añadir a mi bolsa ＋</button></div></div></div>';
renderInlineChoice('detailVariant');
$('detailVariant').addEventListener('change',()=>{const current=find(p.id)||p;const next=currentVariant(current,$('detailVariant').value);if(!next||next.stock<=0)return;detailVariant=next.id;$('detailAvailability').textContent=next.stock+' unidades disponibles';$('detailQty').max=String(next.stock);$('detailQty').value=String(Math.max(1,Math.min(Number($('detailQty').value)||1,next.stock)));$('detailQty').disabled=false;$('addToCart').disabled=false;});
$('addToCart').addEventListener('click',()=>{const qty=Number($('detailQty').value);if(addCart(p.id,detailVariant,qty)){$('productDialog').close();toast('Agregado a tu bolsa.');}});
const zoom=$('detailZoom');if(zoom){const open=()=>{$('zoomImage').src=url;showDialog($('imageDialog'));};zoom.addEventListener('click',open);zoom.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});}
showDialog($('productDialog'));}
function addCart(id,variantId,qty){const p=find(id),v=currentVariant(p,variantId);if(!p||!v||!available(p)||!Number.isInteger(qty)||qty<1){toast('Selecciona una cantidad válida.');return false;}let item=cart.find(x=>x.id===id&&x.variant===variantId);if((item?.qty||0)+qty>v.stock){toast('No hay suficientes unidades disponibles.');return false;}if(item)item.qty+=qty;else cart.push({id,variant:variantId,qty});persistCart();renderCart();return true;}
function renderCart(){let total=0,count=0;const rows=cart.map((item,i)=>{const p=find(item.id),v=currentVariant(p,item.variant);const valid=!!p&&!!v&&p.visible&&v.stock>=item.qty&&item.qty>0;count+=item.qty;if(valid)total+=p.price*item.qty;
return '<div class="cart-line">'+(p?photo(p,'mini-image'):'<div class="image-placeholder mini-image">P.</div>')+'<div><strong>'+esc(p?.name||'Prenda no disponible')+'</strong><small>'+esc(v?v.size+' · '+v.color:'Variante no disponible')+'</small><small>'+(!valid?'Cantidad no disponible':money(p.price*item.qty))+'</small><div class="qty"><button data-adjust="'+i+'" data-delta="-1" aria-label="Reducir cantidad">−</button><span>'+item.qty+'</span><button data-adjust="'+i+'" data-delta="1" aria-label="Aumentar cantidad" '+(!p||!v||item.qty>=v.stock?'disabled':'')+'>+</button></div></div><button data-remove="'+i+'" class="remove" aria-label="Quitar prenda">×</button></div>';}).join('');
$('cartItems').innerHTML=rows||'<p class="empty">Tu bolsa está vacía.</p>';$('cartTotal').textContent=money(total);$('cartCount').textContent=count;$('mobileCount').textContent=count;$('mobileCount').hidden=count===0;
$('checkout').disabled=!cart.length||cart.some(item=>{const p=find(item.id),v=currentVariant(p,item.variant);return !p||!v||!p.visible||v.stock<item.qty||item.qty<1;});
$('checkoutNote').textContent=demo?'Vista previa: puedes copiar un pedido de ejemplo. No se enviará a una tienda real.':'Agregar a la bolsa no reserva las prendas; la disponibilidad debe confirmarse.';
$('checkout').textContent=demo||!CONFIG.whatsappNumber?'Copiar pedido':'Pedir por WhatsApp ↗';
}
async function checkout(){try{const fresh=await getData();data=fresh;renderCart();if($('checkout').disabled){toast('Revisa el stock antes de continuar.');return;}const lines=cart.map(item=>{const p=find(item.id),v=currentVariant(p,item.variant);return p.name+' · '+v.size+' · '+v.color+' × '+item.qty+' — '+money(p.price*item.qty)+(safeImage(p.image_url)&&!p.image_url.startsWith('data:')?'\nFoto: '+safeImage(p.image_url):'');});
const total=cart.reduce((sum,item)=>sum+find(item.id).price*item.qty,0);
const msg=(demo?'Pedido de ejemplo — BY POLI (vista previa)':'Hola, BY POLI. Quisiera consultar estas prendas:')+'\n\n'+lines.join('\n\n')+'\n\nTotal estimado: '+money(total);
if(!demo&&/^\d{8,15}$/.test(CONFIG.whatsappNumber)){location.href='https://wa.me/'+CONFIG.whatsappNumber+'?text='+encodeURIComponent(msg);}else{try{await navigator.clipboard.writeText(msg);toast('Pedido copiado.');}catch{window.prompt('Copia tu pedido:',msg);}}
}catch{toast('No pudimos verificar el inventario. Intenta nuevamente.');}}
let lastSignature='',loading=false,sharedOpened=false;
const sharedParams=new URLSearchParams(location.search);
async function refresh(){if(loading)return;loading=true;try{const next=await getData();const signature=JSON.stringify(next);if(signature!==lastSignature){const prevDetail=find(detailId);data=next;lastSignature=signature;syncFeatured();renderFilters();render();if($('productDialog').open){const p=find(detailId);if(!p||!p.visible)$('productDialog').close();else if(JSON.stringify(p)!==JSON.stringify(prevDetail))detail(p,detailVariant);}}if(initialReady)openSharedProduct();$('catalogError').hidden=true;}catch(e){$('catalogError').textContent='No pudimos cargar la colección. Intenta nuevamente.';$('catalogError').hidden=false;$('catalogInfo').textContent='Sin conexión';}finally{loading=false;}}

function openSharedProduct(){
  if(sharedOpened||!lastSignature)return;
  sharedOpened=true;const id=sharedParams.get('product');if(!id)return;
  const p=find(id);if(p?.visible){const color=sharedParams.get('color');const selected=p.variants.find(v=>v.color===color&&v.stock>0);detail(p,selected?.id);}
  else toast('Esta prenda ya no está disponible en la tienda.');
}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function preloadPhoto(img){
  if(!img)return;
  img.loading='eager';
  if(typeof img.decode==='function'){try{await img.decode();}catch{}return;}
  if(img.complete)return;
  await new Promise(resolve=>{img.addEventListener('load',resolve,{once:true});img.addEventListener('error',resolve,{once:true});});
}
async function waitFeatured(){
  const img=$('heroImage');
  while(!initialReady&&heroUrl&&img.hidden)await pause(75);
  if(!initialReady&&heroUrl&&!img.hidden)await preloadPhoto(img);
}
async function startStore(){
  let timer,timedOut=false;
  const timeout=new Promise(resolve=>{timer=setTimeout(()=>{timedOut=true;resolve();},10000);});
  try{
    await Promise.race([(async()=>{
      await refresh();if(initialReady||!lastSignature)return;
      // Decode the featured image and first visible catalog cards before revealing the page.
      const photos=[...$('catalog').querySelectorAll('.photo-wrap img')].slice(0,6);
      const shared=find(sharedParams.get('product'));
      const sharedImage=shared?.visible?safeImage(shared.image_url):'';
      if(sharedImage){const img=new Image();img.src=sharedImage;photos.push(img);}
      await Promise.allSettled([waitFeatured(),...photos.map(preloadPhoto)]);
    })(),timeout]);
  }finally{
    clearTimeout(timer);
    // On very slow connections, never block the site or show a late-changing hero.
    if(timedOut&&(!lastSignature||$('heroImage').hidden)){
      heroSuppressed=true;heroId='';heroUrl='';$('heroImage').hidden=true;$('heroImage').removeAttribute('src');$('featuredProduct').hidden=true;$('inicio').classList.remove('has-product');
    }
    initialReady=true;document.documentElement.classList.remove('bp-preloading');
    if(!sharedParams.has('product')&&['#inicio','#coleccion','#vendidos'].includes(location.hash))requestAnimationFrame(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView({behavior:'instant'}));
    openSharedProduct();
  }
}

$('year').textContent=new Date().getFullYear();$('demoNotice').hidden=!demo;setupDialogs();
function showFeatured(){const img=$('heroImage');if(heroUrl&&img.getAttribute('src')===heroUrl&&img.naturalWidth>0){img.hidden=false;$('inicio').classList.add('has-product');$('featuredProduct').hidden=false;}}
$('heroImage').addEventListener('load',showFeatured);
$('heroImage').addEventListener('error',()=>{if(heroUrl)failedHeroUrls.add(heroUrl);heroId='';heroUrl='';syncFeatured();});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
if(b.dataset.choice){const select=$(b.dataset.choice),menu=$(b.dataset.choice+'Menu');if(!select||!menu||b.disabled||select.disabled)return;select.value=b.dataset.value;menu.open=false;renderInlineChoice(b.dataset.choice);select.dispatchEvent(new Event('change',{bubbles:true}));$(b.dataset.choice+'Summary')?.focus({preventScroll:true});return;}
if('category'in b.dataset){category=b.dataset.category;for(const chip of $('categoryFilters').querySelectorAll('[data-category]')){const chosen=chip.dataset.category===category;chip.classList.toggle('active',chosen);chip.setAttribute('aria-pressed',String(chosen));}render();}
if(b.dataset.product){const p=find(b.dataset.product);if(p)detail(p);}
if(b.dataset.favorite){const id=b.dataset.favorite;favorites.has(id)?favorites.delete(id):favorites.add(id);writeStore('bp-favs',[...favorites]);if(favoritesOnly)render();else{for(const el of document.querySelectorAll('.product-card'))if(el.dataset.cardId===id)syncFavoriteButton(el,id);}}
if('remove'in b.dataset){cart.splice(Number(b.dataset.remove),1);persistCart();renderCart();}
if('adjust'in b.dataset){const i=Number(b.dataset.adjust),item=cart[i];if(!item)return;const delta=Number(b.dataset.delta);if(delta>0){addCart(item.id,item.variant,1);}else {item.qty--;if(!item.qty)cart.splice(i,1);persistCart();renderCart();}}
});
$('favoriteToggle').addEventListener('click',()=>{favoritesOnly=!favoritesOnly;$('favoriteToggle').setAttribute('aria-pressed',favoritesOnly);render();if($('coleccion').getBoundingClientRect().top>window.innerHeight*.65)$('coleccion').scrollIntoView({behavior:'smooth'});});
['search','sizeFilter','sort'].forEach(id=>$(id).addEventListener(id==='search'?'input':'change',render));
$('clearFilters').addEventListener('click',()=>{category='';favoritesOnly=false;$('favoriteToggle').setAttribute('aria-pressed','false');$('search').value='';$('sizeFilter').value='';$('sort').value='recent';renderFilters();render();});

$('showSold').addEventListener('click',()=>{soldLimit+=8;render();});
['cartOpen','mobileCart'].forEach(id=>$(id).addEventListener('click',()=>{renderCart();showDialog($('cartDialog'));}));
$('checkout').addEventListener('click',checkout);
renderInlineChoice('sizeFilter');renderInlineChoice('sort');renderCart();startStore();setInterval(()=>{if(initialReady&&!document.hidden)refresh();},CONFIG.refreshMs);window.addEventListener('focus',()=>{if(initialReady)refresh();});window.addEventListener('storage',()=>{favorites=new Set(readStore('bp-favs',[]));cart=readStore('bp-cart',[]);refresh();render();});
