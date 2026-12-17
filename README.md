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

Para que funcionen los pedidos y el panel, el proyecto necesita las tablas `hotel_guide`, `hotel_orders` y `hotel_staff`, además de las funciones RPC `hotel_request` y `hotel_track`. El panel requiere que el usuario haya iniciado sesión y esté autorizado en `hotel_staff`. El acceso no se crea desde esta página: debe prepararlo un administrador del proyecto.

Si conectás otra instancia, actualizá el endpoint y la clave pública en `guide.js`, y asegurate de que esa instancia tenga las mismas políticas de acceso y funciones. No publiques credenciales de personal en el código.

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
