# Esplendor Cervantes · Guía del huésped

Guía digital responsive para huéspedes del Esplendor Hotel Cervantes, Montevideo. Incluye información del hotel, experiencias y traslados, pedidos a recepción, seguimiento de pedidos y un panel privado para el personal. La interfaz está en español, portugués e inglés.

## Ejecutar localmente

Es una web estática, sin compilación ni dependencias de npm. Servila por HTTP (no abras `index.html` directamente con `file://`, porque los pedidos consultan Supabase):

```bash
python3 -m http.server 8080 --bind 0.0.0.0
```

Luego abrí `http://localhost:8080`. El panel del personal está en [`/recepcion.html`](./recepcion.html).

## Supabase

La aplicación ya está configurada para el backend Supabase asociado. La clave que aparece en el frontend es una **publishable key**; nunca la reemplaces por una `secret` o `service_role` key.

Para que funcionen los pedidos y el panel, el proyecto usa las tablas `hotel_guide`, `hotel_orders`, `hotel_staff` y `hotel_guide_drafts`, además de las funciones RPC `hotel_request` y `hotel_track`. El contenido publicado, los pedidos compartidos y los borradores por trabajador se guardan en Supabase. La versión de este repositorio está preparada para que el personal inicie sesión con Google OAuth y solo entren cuentas autorizadas en `hotel_staff`; ver [alta multiusuario y configuración OAuth](./supabase/STAFF_ONBOARDING.md).

El registro público de Auth está desactivado y la app tiene el flujo Google con PKCE implementado. El proveedor Google aún debe habilitarse: un administrador necesita guardar el Client ID y Client Secret de un cliente OAuth de Google en Supabase. No se incluyen secretos en Git ni en el navegador. Las URLs de callback y los pasos están documentados en la guía de alta.

Supabase es el almacenamiento principal de los datos compartidos del proyecto. La preferencia de idioma, los IDs de seguimiento del navegador y la sesión Auth permanecen en el dispositivo como estado/preferencias por dispositivo; las credenciales de sesión no se guardan como filas en la base. Los datos de demostración se mantienen aislados en almacenamiento local. Los archivos estáticos (fotos, marca e iconos) siguen versionados junto al sitio, no en Supabase Storage.

Si conectás otra instancia, actualizá el endpoint y la clave pública en `guide.js`, y asegurate de que esa instancia tenga las mismas políticas de acceso y funciones. No publiques credenciales de personal en el código.

## Desarrollo y pruebas

El modo de demostración evita tocar Supabase y se activa automáticamente solo en `localhost` (incluidos sus subdominios), las direcciones loopback `127.0.0.0/8` y `::1`, o la vista previa de Arena (`*.e2b.app`):

- Guía: `/`
- Recepción: `/recepcion.html`
- El modo acepta credenciales de prueba, guarda pedidos y borradores en el almacenamiento local del navegador y ofrece un botón para reiniciarlos. No lo uses como acceso real en producción. Agregar `?demo=1` en un dominio de producción **no** activa el simulador: allí la aplicación nunca debe probar contra la base real por accidente.

Ejecutá las comprobaciones sin instalar dependencias:

```bash
./scripts/test.sh
```

Para el flujo manual aislado, abrí la guía, enviá un pedido con datos ficticios, entrá a `/recepcion.html` con cualquier credencial de prueba, filtrá/asigná/cambiá el estado y volvé a `Mis pedidos` para confirmar el seguimiento. Los datos de ambas páginas comparten el almacenamiento local de ese navegador; el botón de recepción los reinicia.

Los avisos internos (contador de pedidos nuevos, sonido y acciones de recepción) solo existen en `/recepcion.html`; la página del huésped no carga ese script ni esos controles. El huésped sí recibe confirmación y puede consultar únicamente los estados de sus propios IDs de seguimiento.

La sesión Auth del personal se conserva solo en la pestaña y se renueva con el refresh token. El editor permite guardar un borrador en Supabase por usuario, previsualizarlo y confirmar antes de publicar; la demostración local usa borradores locales. La bandeja combina búsqueda, filtros por fecha/estado/responsable, asignación personal de pedidos y aviso de pedidos nuevos. Actualiza cada 15 segundos. La tabla `hotel_orders` no está en la publicación Realtime; se mantuvo polling por ahora. Habilitar Realtime requeriría verificar primero las políticas de acceso y acordar la latencia deseada.

Las tres migraciones ya están aplicadas al proyecto de producción: `20261217220254_order_assignment` agrega asignación opcional de pedidos y el permiso de actualización de esa columna; `20261217220301_staff_guide_drafts` crea borradores individuales con RLS; y `20261217220305_staff_policy_hardening` limita edición de guía y pedidos a `hotel_staff.id = auth.uid()`. Se verificaron las columnas, políticas y permisos resultantes. No se borraron pedidos ni se configuró purga remota.

## Privacidad y retención

El formulario informa al huésped que sus datos se envían a recepción; el dispositivo guarda el identificador de seguimiento hasta 7 días y permite borrarlo. La tabla remota de pedidos todavía no tiene borrado automático. No configuré una purga arbitraria: el hotel debe aprobar cuánto tiempo conservar nombre, habitación y pedido antes de habilitarla.

La rama de preview `esplendor-dev` de Supabase no tiene datos y es temporal; no sirvió como entorno persistente de validación. Por pedido del hotel, las migraciones aditivas y el endurecimiento RLS se aplicaron al proyecto existente sin modificar ni purgar pedidos. Para cambios futuros de esquema, crea primero una instancia de desarrollo persistente y prueba allí. La interfaz local y la vista Arena siguen usando un simulador aislado.

## Vercel

El proyecto Vercel existente `esplendor-` todavía está enlazado a `chaindev17/esplendor-`, no a este repositorio, y su deployment de producción conocido corresponde al commit inicial `3d7a37b`. El proyecto aplica protección SSO a los dominios `.vercel.app` y no tiene un dominio personalizado verificado. No publiqué esta versión ni cambié esa protección: primero hay que enlazar `recepcionesplendorcervantes-png/esplendor`, decidir el dominio público del hotel y configurar Google OAuth en Supabase. Sin esos pasos, huéspedes y personal no pueden usar el sitio nuevo públicamente.

## Antes de publicar

- Confirmá horarios, precios, teléfonos, enlaces y textos con el hotel; pueden cambiar.
- Verificá los permisos/licencias de las fotografías y la marca.
- El QR imprimible del panel apunta al dominio desde el que lo abriste. Generá el cartel desde el dominio definitivo; el QR de Wi-Fi (`wifi.png`) es independiente.
- Los archivos de imágenes e identidad visual son los aportados para este proyecto. Las fuentes declaradas originalmente son:
  - Marca: [Wyndham Media Assets](https://corporate.wyndhamhotels.com/media-assets/esplendor-boutique-hotels/)
  - Hotel: [Descubrí Montevideo](https://www.descubrimontevideo.uy/esplendor-wyndham-montevideo-cervantes) y [Wyndham](https://www.wyndhamhotels.com/es-xl/esplendor/montevideo-uruguay/esplendor-hotel-cervantes/overview)
  - Espectáculos: [Tango Show Montevideo](https://tangoshowmontevideo.com/es/) y [Fever](https://feverup.com/m/553225)
  - Ciudades: [Adobe Stock](https://stock.adobe.com/es/search?k=%22palacio+salvo%22) y [Viaje a Uruguay](https://sitioanterior.viajeauruguay.com/colonia/calle-de-los-suspiros.php)
  - Bodegas: [Descubrí Montevideo](https://www.descubrimontevideo.uy/bouza-bodega-boutique) y [Trip.com](https://us.trip.com/travel-guide/attraction/montevideo/pizzorno-winery-50633325/)

`qrcode.js` conserva el aviso de licencia MIT y el crédito de su autor en el encabezado del archivo.
