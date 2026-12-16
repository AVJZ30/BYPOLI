import {CONFIG} from './config.js';
export const demo = !CONFIG.supabaseUrl || !CONFIG.supabasePublishableKey;
const key='bypoli-demo-v1';
const uuid=()=>crypto.randomUUID();
const categories=[{id:'cat-1',name:'Blusas'},{id:'cat-2',name:'Vestidos'},{id:'cat-3',name:'Pantalones'}];
const seed = () => ({categories,products:[
  {id:'sample-1',name:'Blusa Aura',category_id:'cat-1',price:18.5,description:'Ejemplo de una blusa ligera de estilo casual.',image_url:'',visible:true,variants:[{id:'v1',size:'S',color:'Marfil',hex:'#e4dbbb',stock:2},{id:'v2',size:'M',color:'Oliva',hex:'#9ca489',stock:3}],created_at:'2026-01-03T10:00:00Z'},
  {id:'sample-2',name:'Vestido Amelie',category_id:'cat-2',price:28,description:'Prenda de muestra para probar el catálogo.',image_url:'',visible:true,variants:[{id:'v3',size:'M',color:'Ciruela',hex:'#bc9aa9',stock:1}],created_at:'2026-01-02T10:00:00Z'},
  {id:'sample-3',name:'Pantalón Terra',category_id:'cat-3',price:24.9,description:'Ejemplo de una prenda de corte relajado.',image_url:'',visible:true,variants:[{id:'v4',size:'L',color:'Arena',hex:'#bfaa8f',stock:5}],created_at:'2026-01-01T10:00:00Z'},
  {id:'sample-4',name:'Blusa Siena',category_id:'cat-1',price:19.9,description:'Prenda de muestra agotada.',image_url:'',visible:true,variants:[{id:'v5',size:'S',color:'Cacao',hex:'#b89581',stock:0}],created_at:'2025-12-30T10:00:00Z'}
],sales:[]});
function load(){try{const d=localStorage.getItem(key);if(d)return JSON.parse(d);}catch{}return seed();}
function persist(data){try {localStorage.setItem(key,JSON.stringify(data));} catch{throw new Error('No se pudo guardar localmente. Reduce el tamaño de las fotografías o libera espacio.');}}
let clientPromise;
async function client(){
  if(demo)throw new Error('Supabase aún no está configurado.');
  if(!clientPromise)clientPromise=(async()=>{
    if(CONFIG.supabasePublishableKey.startsWith('sb_secret_'))throw new Error('No use una clave secreta en el navegador.');
    if(CONFIG.supabasePublishableKey.split('.').length===3) {try{const payload=JSON.parse(atob(CONFIG.supabasePublishableKey.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));if(payload.role!=='anon')throw new Error('Clave no pública');}catch{throw new Error('Utiliza una clave publishable o anon, nunca service_role.');}}
    const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.1/+esm');
    return createClient(CONFIG.supabaseUrl,CONFIG.supabasePublishableKey,{auth:{detectSessionInUrl:false,storageKey:'bypoli-auth-v2'}});
  })().catch(error=>{clientPromise=undefined;throw error;});
  return clientPromise;
}
function unwrap(result){if(result.error)throw new Error(result.error.message);return result.data;}
function publicProducts(products){return products.filter(p=>p.visible);}
export async function getData(admin=false){
  if(demo){const d=load();return {...d,products:admin?d.products:publicProducts(d.products),sales:admin?d.sales:[]};}
  const c=await client();
  const products=c.from('bp_products').select('*').order('created_at',{ascending:false});
  const [p,cats,sales]=await Promise.all([admin?products:products.eq('visible',true),c.from('bp_categories').select('*').order('name'),admin?c.from('bp_sales').select('*').order('created_at',{ascending:false}):Promise.resolve({data:[]})]);
  return {products:unwrap(p),categories:unwrap(cats),sales:unwrap(sales)};
}
export function authMessage(error){
  const message=String(error?.message||error||'');const code=error?.code;
  if(code==='invalid_credentials'||/invalid login credentials/i.test(message))return 'Correo o contraseña incorrectos. Verifica la cuenta en Supabase.';
  if(code==='email_not_confirmed'||/email not confirmed/i.test(message))return 'El correo aún no está confirmado en Supabase.';
  if(error?.name==='AbortError'||/signal is aborted|lock.*(timeout|acquir)|aborterror/i.test(message))return 'La conexión de inicio de sesión se interrumpió. Vuelve a intentar.';
  if(/failed to fetch|network error|load failed/i.test(message))return 'No se pudo conectar con Supabase. Verifica tu conexión e intenta nuevamente.';
  return message||'No se pudo iniciar sesión.';
}
async function hasAdmin(c,userId){
  if(!userId)return false;
  const result=await c.from('bp_admins').select('user_id').eq('user_id',userId).maybeSingle();
  if(result.error)throw new Error('No se pudo verificar el permiso de administrador: '+result.error.message);
  return !!result.data;
}
export async function authorized(){
  if(demo)return true;
  const c=await client();const {data,error}=await c.auth.getUser();
  if(error){if(error.name==='AuthSessionMissingError'||error.code==='session_not_found')return false;throw error;}
  return hasAdmin(c,data?.user?.id);
}
export async function login(email,password){
  const c=await client();const {data,error}=await c.auth.signInWithPassword({email,password});
  if(error)throw error;
  if(!await hasAdmin(c,data?.user?.id)){
    await c.auth.signOut({scope:'local'});
    throw new Error('Esta cuenta no tiene permiso de administración. Autorízala en bp_admins.');
  }
}
export async function logout(){if(!demo)unwrap(await (await client()).auth.signOut());}
export function validateProduct(p){
  if(!p.name?.trim()||!p.category_id||!Number.isFinite(Number(p.price))||Number(p.price)<=0||Number(p.price)>100000)throw new Error('Completa nombre, categoría y precio válido.');
  if(!Array.isArray(p.variants)||!p.variants.length||p.variants.length>60)throw new Error('Agrega entre 1 y 60 variantes.');
  const pairs=new Set(),ids=new Set();
  for(const v of p.variants){const pair=v.size.trim().toLowerCase()+'|'+v.color.trim().toLowerCase();if(!v.id||ids.has(v.id)||!v.size.trim()||!v.color.trim()||v.size.length>25||v.color.length>40||!/^#[0-9a-f]{6}$/i.test(v.hex)||!Number.isInteger(v.stock)||v.stock<0||v.stock>999999)throw new Error('Cada variante requiere talla, color, tono y stock entero válido.');if(pairs.has(pair))throw new Error('No repitas la misma talla y color.');pairs.add(pair);ids.add(v.id);}
}
export async function saveProduct(p,id){
  validateProduct(p);
  if(demo){const d=load();if(!d.categories.some(c=>c.id===p.category_id))throw new Error('Categoría inválida.');if(id){const i=d.products.findIndex(x=>x.id===id);if(i<0)throw new Error('Prenda no encontrada.');d.products[i]={...d.products[i],...p};}else d.products.unshift({...p,id:uuid(),created_at:new Date().toISOString()});persist(d);return;}
  const c=await client();unwrap(id?await c.from('bp_products').update(p).eq('id',id).select('id').single():await c.from('bp_products').insert(p).select('id').single());
}
export async function deleteProduct(id){if(demo){const d=load();d.products=d.products.filter(p=>p.id!==id);persist(d);return;}unwrap(await (await client()).from('bp_products').delete().eq('id',id).select('id').single());}
export async function setVisible(id,visible){if(demo){const d=load(),p=d.products.find(p=>p.id===id);if(!p)throw new Error('Prenda no encontrada.');p.visible=visible;persist(d);return;}unwrap(await (await client()).from('bp_products').update({visible}).eq('id',id).select('id').single());}
export async function saveCategory(name,id){name=name.trim();if(!name||name.length>48)throw new Error('Nombre de categoría inválido.');if(demo){const d=load();if(d.categories.some(c=>c.name.toLowerCase()===name.toLowerCase()&&c.id!==id))throw new Error('Ya existe esa categoría.');if(id){const cat=d.categories.find(c=>c.id===id);if(!cat)throw new Error('Categoría no encontrada.');cat.name=name;}else d.categories.push({id:uuid(),name});persist(d);return;}const c=await client();unwrap(id?await c.from('bp_categories').update({name}).eq('id',id).select('id').single():await c.from('bp_categories').insert({name}));}
export async function deleteCategory(id){if(demo){const d=load();if(d.products.some(p=>p.category_id===id))throw new Error('Reasigna las prendas de esta categoría antes de eliminarla.');d.categories=d.categories.filter(c=>c.id!==id);persist(d);return;}unwrap(await (await client()).from('bp_categories').delete().eq('id',id).select('id').single());}
export function applySale(data,productId,variantId,quantity,price){if(!Number.isInteger(quantity)||quantity<1||!Number.isFinite(price)||price<=0||price>100000)throw new Error('Cantidad o precio inválido.');const p=data.products.find(p=>p.id===productId),v=p?.variants.find(v=>v.id===variantId);if(!v||quantity>v.stock)throw new Error('No hay suficientes unidades disponibles.');v.stock-=quantity;const sale={id:uuid(),product_id:p.id,product_name:p.name,size:v.size,color:v.color,quantity,unit_price:price,created_at:new Date().toISOString()};data.sales.unshift(sale);return sale;}
export async function recordSale(productId,variantId,quantity,price){if(demo){const d=load();applySale(d,productId,variantId,quantity,price);persist(d);return;}unwrap(await (await client()).rpc('bp_record_sale',{p_product_id:productId,p_variant_id:variantId,p_quantity:quantity,p_price:price}));}
export async function deleteSale(id){if(demo){const d=load();d.sales=d.sales.filter(s=>s.id!==id);persist(d);return;}unwrap(await (await client()).from('bp_sales').delete().eq('id',id).select('id').single());}
export async function uploadImage(file){if(!file)return '';const types={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};if(!types[file.type]||file.size>5*1024*1024)throw new Error('Elige una imagen JPG, PNG o WEBP de hasta 5 MB.');
  if(demo){const img=await createImageBitmap(file);const canvas=document.createElement('canvas'),ratio=Math.min(1,720/Math.max(img.width,img.height));canvas.width=Math.round(img.width*ratio);canvas.height=Math.round(img.height*ratio);const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close();return canvas.toDataURL('image/jpeg',.78);}
  const c=await client(),path=uuid()+'.'+types[file.type];unwrap(await c.storage.from('bypoli-images').upload(path,file,{contentType:file.type,upsert:false}));return c.storage.from('bypoli-images').getPublicUrl(path).data.publicUrl;
}
