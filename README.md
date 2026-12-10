# ArtPedidos

Aplicación personal para organizar pedidos de arte por entregar y entregados. Incluye datos del cliente, artículos, total, estado y notas.

Cada pedido puede llevar una o varias categorías (por ejemplo, Chibis + Icon; también Ilus, Plantillas, Renos, Calis o Drive). Los pedidos de Drive también permiten guardar el correo de la persona. Puedes filtrar y encontrar los pedidos por cualquiera de sus categorías.

Cada artículo puede cobrarse en dinero o diamantes. Los totales se calculan y muestran por separado, tanto en el pedido como en el resumen para WhatsApp.

El resumen superior muestra el dinero facturado y el total de diamantes acumulados en los pedidos.

## Descargas para PC

- [Descargar para Windows (ZIP)](https://github.com/Mininobbi/ArtPedidos/releases/latest/download/ArtPedidos-Windows.zip)
- [Descargar para Linux Mint (TAR.GZ)](https://github.com/Mininobbi/ArtPedidos/releases/latest/download/ArtPedidos-LinuxMint.tar.gz)

En Windows, extrae el ZIP completo y abre `ArtPedidos.exe`. En Linux Mint, extrae el TAR.GZ y ejecuta `Abrir-ArtPedidos.sh`; para agregar ArtPedidos al menú de aplicaciones, ejecuta `instalar-en-mint.sh`.

## Usar en teléfono, Windows o Linux

La aplicación web está publicada en:

https://mininobbi.github.io/ArtPedidos/

En Android puedes abrir el enlace con Chrome y elegir **Instalar aplicación** o **Añadir a pantalla de inicio**. En iPhone, ábrelo con Safari, toca **Compartir** y elige **Añadir a pantalla de inicio**. También puedes usar la página desde el navegador de una PC con Windows o Linux.

## Sincronizar tus pedidos entre dispositivos

La sincronización privada ya está configurada. En cada dispositivo:

1. Abre **Sincronizar**.
2. Crea una cuenta con tu correo y una contraseña.
3. Confirma el correo si Supabase te lo solicita.
4. Inicia sesión con esa misma cuenta en los demás dispositivos.

Usa la misma cuenta para ver los mismos pedidos. Cada cuenta solo puede leer y guardar sus propios datos. El código y la clave `publishable` son públicos; nunca incluyas una clave `secret` o `service_role` en la aplicación.

## Compilar desde el proyecto

Con Node.js y las dependencias instaladas:

- `npm start` abre la aplicación de escritorio.
- `npm run dist:win` crea la versión Windows.
- `npm run dist:linux` crea los paquetes Linux.
