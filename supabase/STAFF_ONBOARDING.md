# Alta multiusuario para Recepción

Cada trabajador usa su propia cuenta de Google. El botón de `/recepcion.html` inicia Google OAuth con PKCE; Supabase y RLS verifican que el usuario también esté autorizado en `public.hotel_staff`. No se comparten cuentas ni contraseñas. El alta no es abierta: la cuenta se invita primero desde Supabase.

## Activación única de Google OAuth

La aplicación no necesita ni contiene el secreto OAuth de Google. Un administrador del hotel debe configurarlo una vez:

1. En Google Cloud Console, crea un cliente OAuth de tipo **Aplicación web**.
2. Añade como URI de redirección autorizada la callback de Supabase:

   ```text
   https://twxpnuvffjacugusdukj.supabase.co/auth/v1/callback
   ```

3. En Supabase Dashboard → **Authentication → Sign In / Providers → Google**, habilita Google y guarda el Client ID y el Client Secret del cliente. El secreto se guarda solo en Supabase; **no** lo pongas en este repositorio, Vercel ni el JavaScript del navegador.
4. En **Authentication → URL Configuration**, usa como Site URL `https://esplendor-nine.vercel.app` y permite el retorno exacto `https://esplendor-nine.vercel.app/recepcion.html`. Si el hotel cambia el dominio, actualiza ambos valores y las URLs autorizadas del cliente OAuth; evita comodines.
5. Prueba iniciar y cerrar sesión con una cuenta autorizada antes de incorporar al resto del personal.

El acceso de Google no queda operativo hasta que se complete el paso 3. La cuenta conectada en Gmail no sustituye al cliente OAuth de Google.

## Invitar y autorizar a un trabajador

1. En Supabase Dashboard → **Authentication → Users → Invite user**, invita la dirección Google/Gmail individual del trabajador. El trabajador debe completar la invitación usando exactamente esa dirección.
2. Cuando el usuario aparezca en `auth.users`, autorízalo con su UUID desde el SQL Editor del proyecto:

   ```sql
   insert into public.hotel_staff (id)
   select id
   from auth.users
   where lower(email) = lower('empleado@gmail.com')
   on conflict (id) do nothing;
   ```

3. El trabajador abre `/recepcion.html` y elige **Continuar con Google**. Si Supabase no vincula automáticamente la identidad Google verificada con la cuenta invitada, revisa la configuración de identity linking y prueba con una sola cuenta antes de dar acceso al equipo.

Para quitar acceso al panel, elimina su fila de `public.hotel_staff`. Para revocar también la identidad, deshabilita o elimina el usuario desde Supabase Auth. La base no tiene roles diferentes: todos los usuarios autorizados tienen los mismos permisos.

## Seguridad

- El código solo expone la publishable key de Supabase; nunca requiere una service-role key en el navegador.
- Las políticas RLS de edición de guía y pedidos deben comprobar `hotel_staff.id = auth.uid()`; estar autenticado por sí solo no alcanza.
- Mantén desactivado el registro público y gestiona las cuentas mediante invitaciones. El personal autorizado se controla aparte en `hotel_staff`.
- Las migraciones deben quedar aplicadas en la instancia que use el hotel: asignación de pedidos, borradores por trabajador y endurecimiento de RLS.
