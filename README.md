# BY POLI — Moda con amor

Tienda boutique original, adaptable y administración de inventario para BY POLI.
Paleta crema, verde oliva y ciruela; fotografía editorial generada para el diseño (no representa una prenda real a la venta).

## Vista previa

Sitio estático, sin compilación. Abre el directorio con un servidor HTTP, por ejemplo:

```sh
python -m http.server 8000
```

- `index.html`: catálogo, filtros de categoría/talla/búsqueda, favoritos, detalle con zoom, bolsa y preparación del pedido.
- `admin.html`: resumen, inventario, registro y edición de prendas, variantes de talla/color con stock independiente, ventas, prendas agotadas, categorías.
- `terminos.html`: información provisional de cómo preparar pedidos; las condiciones comerciales finales deben ser confirmadas por la tienda.

Sin credenciales, el sitio muestra **una demostración local** con prendas ficticias y el panel no solicita contraseña. Los cambios se guardan solo en el navegador, no se sincronizan con otros dispositivos. El pedido de demo solo se copia.

## Configurar la tienda real

1. Crea o abre el proyecto Supabase **de BY POLI**, no el de M&J Shop.
2. Ejecuta `supabase/SETUP_BYPOLI.sql` una única vez en SQL Editor.
3. En Authentication > Users, crea la cuenta administrativa y confirma su correo. Deshabilita el registro público si no lo necesitas.
4. En SQL Editor, autoriza el usuario (sustituye el correo): 
   `insert into public.bp_admins(user_id) select id from auth.users where email='CORREO_ADMIN';`
5. Completa `config.js` con URL y **publishable key** (o legacy anon pública), nunca `service_role` ni `sb_secret`. El cliente se conecta al proyecto con Supabase Auth y RLS.
6. Completa `whatsappNumber` con código de país y número sin +, espacios ni guiones. Sin ese número se puede copiar el pedido, pero no se abre WhatsApp.
7. Publica el repositorio en un hosting estático como Netlify o Cloudflare Pages (raíz del repositorio, sin comando de build).
8. Comprueba con una cuenta administrativa y una sesión anónima que el catálogo y las ventas funcionan y las prendas ocultas no se exponen. Ejecuta los asesores de seguridad en Supabase.

Los datos de demostración **no se trasladan** automáticamente a producción. El proyecto real empieza sin productos. La imagen editorial es visual decorativa. El bucket de fotos es público por diseño para mostrar imágenes de prendas; no subas información privada allí. Las imágenes no se eliminan automáticamente cuando se borra una prenda (para evitar borrar fotos referenciadas por otros registros).

El registro de venta real es una operación atómica que bloquea la fila de producto, verifica la variante y registra la venta junto con el descuento de stock. Eliminar un registro de venta no repone unidades; reponer manualmente desde la edición. La bolsa no reserva ni procesa pagos. El panel no está enlazado desde la tienda; su seguridad depende de Auth/RLS, no de la URL oculta.

## Verificación local

`npm run check` valida sintaxis JavaScript, `npm test` prueba la validación y el descuento de inventario.
