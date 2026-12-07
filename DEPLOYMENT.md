# Preparación de despliegue y compilación

## Backend en Render

El backend ya está creado en Render como servicio web (`ptrainer-api`) y se publica desde la rama `main` de GitHub. Render instala `backend/requirements.txt` y ejecuta Gunicorn desde `backend/config`. El backend usa MongoDB Atlas; el despliegue no crea colecciones ni ejecuta migraciones.

Configuración del servicio en Render (Settings):

- Root Directory: `backend`
- Build Command: `pip install -r requirements.txt`
- Start Command: `gunicorn --chdir config config.wsgi:application`

Variables de entorno en Render (Environment). Los valores reales se escriben solo en Render, nunca en el repositorio:

- `MONGODB_URI`: URI privada de MongoDB Atlas.
- `MONGODB_DB_NAME` y `MONGODB_DB`: nombre de la base de datos.
- `DJANGO_SECRET_KEY`: clave secreta de Django.
- `DJANGO_DEBUG`: `False`.
- `DJANGO_ALLOWED_HOSTS`: dominio del servicio en Render, sin `https://`.
- `PYTHON_VERSION`: versión de Python del proyecto.
- `RESEND_API_KEY` y `RESEND_FROM_EMAIL`: credenciales del proveedor de correo para recuperación de contraseña.
- `PASSWORD_RESET_URL`: `ptrainer://restablecer-contrasena`.

Render entrega `RENDER_EXTERNAL_HOSTNAME`, que Django agrega solo a los hosts permitidos. Si falta `DJANGO_DEBUG`, en Render el modo depuración queda apagado. Las compras simuladas quedan desactivadas en producción.

En MongoDB Atlas, Network Access debe permitir las IP de salida del servicio (Render → Connect → Outbound).

## Variables para compilar la app

Copia `.env.example` como `.env` para desarrollo local. Para compilaciones con EAS, el archivo `.env` no se sube (está en `.gitignore`), así que estas variables se configuran también en Expo/EAS, en los entornos preview y production:

- `EXPO_PUBLIC_API_URL`: URL HTTPS de Render, sin `/api` al final.
- `EXPO_PUBLIC_WHATSAPP_ENTRENADOR`: número internacional del entrenador, solo dígitos. Déjalo vacío hasta recibir el número.

La app agrega `/api` automáticamente a `EXPO_PUBLIC_API_URL`. No pongas claves de MongoDB, Django ni Resend en variables `EXPO_PUBLIC_`: esos valores se incorporan al paquete móvil.

## APK e IPA para revisión interna

La configuración preview de `eas.json` genera un APK para Android y un IPA instalable de iOS. Desde la raíz del proyecto:

    eas build --platform android --profile preview
    eas build --platform ios --profile preview

Para generar el IPA instalable se necesitan una cuenta de Apple Developer, credenciales de firma de Apple y los dispositivos habilitados para distribución interna. La URL de Render debe estar configurada en EAS antes de compilar para que la app instalada se conecte.

El perfil production genera un AAB para Google Play y el paquete de distribución de iOS para App Store.

Antes de publicar en Google Play o App Store, cambia el identificador `com.anonymous.p_trainer` en `app.json` (`android.package` e `ios.bundleIdentifier`). Una vez publicada la app, ese identificador no se puede cambiar.

## Primera configuración de Expo/EAS

Instala EAS CLI, inicia sesión y vincula la aplicación a la cuenta Expo del equipo:

    npm install --global eas-cli
    eas login
    eas init

Luego configura las variables de la sección anterior en EAS y ejecuta los comandos de build.
