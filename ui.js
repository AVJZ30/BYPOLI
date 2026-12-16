export const $ = id => document.getElementById(id);
export const esc = value => String(value ?? '').replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
export const money = value => new Intl.NumberFormat('es-EC',{style:'currency',currency:'USD',minimumFractionDigits:2}).format(Number(value)||0);
export const stock = p => (p.variants || []).reduce((sum,v)=>sum+Number(v.stock||0),0);
export const hex = x => /^#[0-9a-f]{6}$/i.test(x||'') ? x : '#d9d5c6';
export function safeImage(value) {
  if (!value) return '';
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) return value;
  try { const url=new URL(value,location.href); return url.protocol==='https:' || (url.origin===location.origin && url.protocol==='http:') ? url.href : ''; } catch { return ''; }
}
export function photo(p,cls='product-image') {
  const url=safeImage(p.image_url);
  return url?'<img class="'+esc(cls)+'" src="'+esc(url)+'" alt="'+esc(p.name)+'" loading="lazy" decoding="async">':'<div class="image-placeholder '+esc(cls)+'" style="--tone:'+hex(p.variants?.[0]?.hex)+'"><span>P.</span><small>SIN FOTOGRAFÍA</small></div>';
}
export function readStore(key,fallback) {try {const data=localStorage.getItem(key);return data?JSON.parse(data):fallback;}catch{return fallback;}}
export function writeStore(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
let timer;
export function toast(message){const el=$('toast');if(!el)return;el.textContent=message;el.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('show'),3000);}
export const formatDate = value => new Intl.DateTimeFormat('es-EC',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Guayaquil'}).format(new Date(value));
export function openDialog(el){if(!el.open)el.showModal();}
export function setupDialogs(){document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>$ (b.dataset.close).close()));document.querySelectorAll('dialog').forEach(d=>{d.addEventListener('click',e=>{if(e.target===d)d.close()});d.addEventListener('close',()=>{if(!document.querySelector('dialog[open]'))document.body.style.overflow=''});});}
export function showDialog(el){openDialog(el);document.body.style.overflow='hidden';}
