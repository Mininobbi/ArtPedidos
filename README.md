# ArtPedidos

Aplicación personal para organizar pedidos de arte por entregar y entregados. Guarda cada pedido con nombre y teléfono del cliente, detalle de los artículos, total, estado, notas y datos de contacto.

## Windows

1. Descarga la carpeta `ArtPedidos` completa.
2. Abre `ArtPedidos.exe` dentro de esa carpeta, o usa el acceso directo del Escritorio.
3. Mantén juntos el ejecutable y los archivos que lo acompañan.

Los pedidos se guardan en el perfil de usuario de Windows. Puedes abrir esa carpeta desde el botón **Carpeta datos** de la aplicación.

## Linux Mint

1. Copia `ArtPedidos-LinuxMint.tar.gz` a Linux Mint y extráelo.
2. Abre la carpeta extraída y ejecuta `Abrir-ArtPedidos.sh`.
3. Para añadirla al menú de aplicaciones, ejecuta `instalar-en-mint.sh`.

## Teléfono

La versión para teléfono se instala desde el navegador como aplicación web. Hace falta publicar los archivos de la app en un sitio HTTPS y configurar la sincronización privada antes de que los pedidos puedan compartirse entre dispositivos. Cuando esté publicada, abre su dirección en el teléfono y elige **Añadir a pantalla de inicio** o **Instalar aplicación** en el menú del navegador.

## Sincronización privada

La app todavía no tiene un servicio de nube conectado. Para activarlo se necesita un proyecto Supabase personal:

1. Crear un proyecto Supabase.
2. Ejecutar `supabase/setup.sql` en su editor SQL.
3. Poner la URL del proyecto y su clave pública `publishable` en `cloud-config.js`.
4. Volver a empaquetar Windows/Linux y publicar los archivos web en HTTPS.
5. Abrir **Sincronizar** en la app, crear una cuenta con correo y contraseña y usar esa misma cuenta en cada dispositivo.

No incluyas una clave secreta de administración en la aplicación. La tabla limita cada fila a la cuenta que inició sesión mediante políticas RLS.

## Compilar desde el proyecto

Con Node.js instalado y las dependencias disponibles:

- `npm start` abre la aplicación de escritorio.
- `npm run dist:win` crea la carpeta de la versión Windows.
- `npm run dist:linux` crea el archivo `.tar.gz` para Linux.
