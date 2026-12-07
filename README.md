# Promocion Sistemas

Aplicacion para gestionar participantes, pagos, egresos y cuotas de una promocion academica.

## Requisitos

- Node.js 22.12 o superior
- npm
- Un proyecto de Supabase con las variables necesarias

## Configuracion

1. Copia `.env.example` como `.env.local`.
2. Completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. También se admite `VITE_SUPABASE_ANON_KEY` para proyectos que usan la clave pública anterior.
3. Instala dependencias con `npm install`.

La app falla al iniciar si las variables de Supabase no existen, para evitar conexiones accidentales a un proyecto incorrecto.

## Scripts

- `npm run dev`: inicia el entorno local
- `npm run build`: genera la compilacion de produccion
- `npm run lint`: ejecuta ESLint
- `npm run preview`: abre la version compilada localmente

## Navegacion

La navegacion interna usa `hash` en la URL, por ejemplo `#/payments` o `#/expenses`, para conservar la vista actual al recargar la pagina.

## Publicación en Cloudflare

El frontend se publica como archivos estáticos en [Promo-sis](https://promo-sis.saidvox.workers.dev). Desde la raíz del repositorio, con `.env.local` configurado para el Supabase correspondiente, genera la compilación:

```sh
npm ci
npm run build
```

En Cloudflare, abre el Worker `promo-sis` y usa **New deployment** para subir el contenido de `dist`. También puedes publicarlo desde una sesión de Wrangler autorizada en la cuenta `saidvox` con `npx --yes wrangler@4.168.0 deploy`.

GitHub Actions compila y publica el Worker con cada cambio en `main`. Usa las variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` y `CLOUDFLARE_ACCOUNT_ID` del repositorio, y el secreto `CLOUDFLARE_API_TOKEN` limitado a `promo-sis`.

Para publicar el cierre de pagos, aplica primero las migraciones de cierre y protección de nombres en el Supabase del proyecto.

## Mesas e invitados

- Cada familia incluye ocho asientos; los extras cuestan S/40 y se ubican en mesas compartidas.
- Las familias se asignan desde el detalle de una mesa numerada en el plano, disponible en celular y escritorio. El plano permite recorrer y ampliar la vista. El selector de familia ordena por fecha y hora de cierre de la cuota; el salón crece con los participantes activos e inscritos.
- La lista de invitados exige nombres y apellidos en cada fila utilizada. Los comprobantes de pago se guardan en Storage privado.
- `mesa_cuentas_sistema` relaciona las cuentas de acceso con sus fichas de participante. Sus elecciones solo pueden cambiarlas el titular o el owner.
- Los vínculos de cuentas de solo acceso y la marca `es_owner` se configuran desde el servidor; los clientes autenticados no tienen permiso para modificarlos. Al incorporar una nueva cuenta, revisar este vínculo sin duplicar su ficha financiera.
