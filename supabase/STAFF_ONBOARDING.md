# Acceso multiusuario para recepción

Cada trabajador debe tener su propio usuario de Supabase Auth; no compartan una cuenta ni contraseñas. La aplicación ya valida que el UUID de la sesión autenticada tenga una fila correspondiente en `public.hotel_staff`. Cada usuario autorizado puede ver y gestionar los pedidos y editar la guía.

## Alta de un trabajador

1. En Supabase Dashboard, abrí **Authentication → Users → Invite user** e invitá el correo laboral. No hace falta compartir una contraseña por chat.
2. Cuando el usuario exista en Auth, autorizalo en `hotel_staff` desde el SQL Editor del entorno que corresponda:

```sql
insert into public.hotel_staff (id)
select id
from auth.users
where lower(email) = lower('empleado@hotel.com')
on conflict (id) do nothing;
```

3. El trabajador entra en `/recepcion.html` con su propio correo y contraseña. La asignación de pedidos se vincula al UUID individual.

Para quitar acceso al panel, eliminá su fila de `public.hotel_staff`; si también debe perder el acceso a Auth, deshabilitá o eliminá su usuario desde el Dashboard.

## Seguridad y estado actual

La configuración inspeccionada de Supabase todavía permite el registro de cuentas (`disable_signup = false`), aunque una cuenta sin fila en `hotel_staff` no puede entrar al panel. Antes de habilitar el uso real, desactivá el registro público y gestioná al personal mediante invitaciones. No se cambió esta configuración ni se ejecutaron migraciones en producción: la rama de preview actual es temporal y no sirve como entorno de validación persistente.

Los usuarios en `hotel_staff` tienen los mismos permisos; aún no existen roles de administrador/solo lectura. Si se necesitan niveles distintos, definirlos antes de habilitar el panel al equipo.
