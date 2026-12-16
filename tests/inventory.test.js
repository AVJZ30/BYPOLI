import test from 'node:test';
import assert from 'node:assert/strict';
import {validateProduct,applySale} from '../db.js';
const p=()=>({id:'one',name:'Blusa',category_id:'cat',price:20,variants:[{id:'v1',size:'M',color:'Oliva',hex:'#778868',stock:3},{id:'v2',size:'S',color:'Marfil',hex:'#fffaaa',stock:2}]});
test('acepta una prenda con variantes válidas',()=>assert.doesNotThrow(()=>validateProduct(p())));
test('rechaza stock negativo y talla/color duplicados',()=>{const product=p();product.variants[0].stock=-1;assert.throws(()=>validateProduct(product));const duplicate=p();duplicate.variants[1]={...duplicate.variants[0],id:'v2'};assert.throws(()=>validateProduct(duplicate));});
test('venta descuenta solo la variante seleccionada y crea registro',()=>{const data={products:[p()],sales:[]};applySale(data,'one','v1',2,20);assert.equal(data.products[0].variants[0].stock,1);assert.equal(data.products[0].variants[1].stock,2);assert.equal(data.sales[0].quantity,2);assert.equal(data.sales[0].unit_price,20);});
test('stock insuficiente no cambia inventario ni historial',()=>{const data={products:[p()],sales:[]};assert.throws(()=>applySale(data,'one','v1',4,20));assert.equal(data.products[0].variants[0].stock,3);assert.equal(data.sales.length,0);});
