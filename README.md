# ArtPedidos

Aplicación personal para organizar pedidos de arte por entregar y entregados. Incluye nombre y teléfono del cliente, detalle de los artículos, total, estado y notas.

## Descargas para PC

- [Descargar para Windows (ZIP)](https://github.com/Mininobbi/ArtPedidos/releases/latest/download/ArtPedidos-Windows.zip)
- [Descargar para Linux Mint (TAR.GZ)](https://github.com/Mininobbi/ArtPedidos/releases/latest/download/ArtPedidos-LinuxMint.tar.gz)

En **Windows**, extrae el ZIP completo y abre `ArtPedidos.exe` dentro de la carpeta extraída. En **Linux Mint**, extrae el TAR.GZ y ejecuta `Abrir-ArtPedidos.sh`; para agregarla al menú de aplicaciones, ejecuta `instalar-en-mint.sh`.

## Abrir e instalar en el teléfono

La aplicación web está publicada en:

https://mininobbi.github.io/ArtPedidos/

- **Android:** abre el enlace con Chrome y elige **Instalar aplicación** o **Añadir a pantalla de inicio** desde el menú.
- **iPhone:** abre el enlace con Safari, toca **Compartir** y selecciona **Añadir a pantalla de inicio**.

La página y el código son públicos. Hasta configurar la nube, los pedidos se guardan localmente en cada dispositivo y no se sincronizan entre ellos.

## Activar la sincronización privada

La sincronización por Internet todavía necesita un proyecto Supabase personal:

1. Crear un proyecto Supabase y ejecutar `supabase/setup.sql` en el editor SQL.
2. Configurar la URL del proyecto y su clave pública `publishable` en `cloud-config.js`.
3. Publicar los cambios y abrir **Sincronizar** en cada dispositivo.
4. Crear una cuenta personal y usar la misma en todos tus dispositivos.

No incluyas una clave secreta de administración en la aplicación. Las políticas RLS de la tabla limitan los pedidos a la cuenta conectada.

## Compilar desde el proyecto

Con Node.js y las dependencias instaladas:

- `npm start` abre la app de escritorio.
- `npm run dist:win` crea la versión Windows.
- `npm run dist:linux` crea el archivo `.tar.gz` para Linux.