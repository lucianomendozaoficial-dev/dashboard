# Dashboard · Zuma Suite

Panel del **dueño del súper**. Entra con usuario y contraseña; los datos viven en el **Supabase de
ese súper**, no en GitHub. Desde acá se gestionan ventas, clientes, productos, ofertas,
cuentas de cajera/POS y cierres.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | El panel completo (HTML + CSS + JS) con login por súper |
| `global.js` | URL y clave publishable del proyecto global Zuma |
| `tenant.js` | Resuelve el súper (`?super=S001`) y conecta su Supabase |
| `manifest.json` / `sw.js` | PWA y caché (nunca cachea Supabase) |
| `icon-*.png` | Íconos de la app |

## Cómo se entra

1. Central Zuma abre `dashboard/index.html?super=S001`.
2. El panel pide el registro a Zuma global y conecta el Supabase de ese súper.
3. Pide usuario/contraseña. La cuenta admin se crea al instalar el SQL del súper.
4. Las cuentas de Caja y Punto también se pueden crear desde **Central Zuma → Cajeras**. La cajera
   elige su cuenta en la app, sin contraseña.

## Clientes

El Dashboard muestra **sólo los clientes que alguna vez compraron en ese súper**. La cuenta global
del cliente vive en el proyecto **Zuma**; cuando confirma una compra, la base del súper crea/actualiza
su ficha local para el panel. Si el cliente nunca compró ahí, no aparece.
El jefe **no puede editar** nombre, apellido, DNI, nacimiento, email ni compras del cliente: sólo
**dirección y celular**.

Los puntos se retiraron: no se muestran ni se suman.

## Cómo se cobra

1. El cliente arma la compra en **Zuma**, elige el medio de pago y genera un **ID único + QR**.
2. La cajera escanea ese QR en **Caja** (o escribe el ID), revisa la compra y toca **Confirmar**.
3. La venta se guarda en el Supabase del súper (`live_sales` + `ventas.json`) y el cobro en
   `cobros-caja/AAAA-MM.json`.
4. Zuma detecta la confirmación en tiempo real y muestra el comprobante.
5. **Punto** hace lo mismo para ventas de mostrador.
6. El Dashboard muestra ventas, cobros y cierres de todos los canales.

## Datos del súper

| Documento / tabla | Contenido |
|---|---|
| `usuarios.json` | Clientes que compraron ahí, con historial local; **sin puntos** |
| `productos.json` | Catálogo y ofertas |
| `ventas.json` | Ventas confirmadas |
| `cobros-caja/AAAA-MM.json` | Cobros por medio |
| `cobros-caja/cierres.json` | Cierres de caja |
| `historial.json` | Meses cerrados |
| `staff_auth` | Cuentas de dueño, cajera y POS (bcrypt) |

## Probar

```bash
node _smoke.js
```

Abre `index.html?super=S001` desde un servidor local (no como archivo) y probá el login y las
secciones. La cámara y las conexiones necesitan HTTPS o `localhost`.
