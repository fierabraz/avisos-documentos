# Instalar la web de avisos

Hazlo desde la cuenta de Google que enviará los correos. Solo se hace una vez.

1. Crea una hoja de cálculo vacía en https://sheets.new y ponle un nombre.
2. En la hoja, abre **Extensiones > Apps Script**.
3. Borra lo que aparece en `Código.gs` y pega todo el contenido de `Codigo.gs`.
4. Con el botón **+** junto a "Archivos", agrega un archivo **HTML** llamado `Index` (con I mayúscula, sin `.html`). Borra su contenido, pega el de `Index.html` y guarda.
5. En la barra superior elige la función `instalar` y pulsa **Ejecutar**. Google pedirá permiso para usar tus hojas de cálculo, enviar correo y programar el envío diario. Como el código es tuyo y no está verificado por Google, puede aparecer una advertencia: entra en la configuración avanzada para continuar.
6. Pulsa **Implementar > Nueva implementación**, elige el tipo **Aplicación web**, que se ejecute como **tú** y que tenga acceso **cualquier usuario**. Pulsa **Implementar**.
7. Abre una vez la dirección terminada en `/exec`. La lista se abre directamente, sin clave.
8. Vuelve a la hoja, recárgala y abre el menú **Avisos > Ver enlace para el equipo**. Es la misma dirección, lista para compartir.

Para probar, agrega un documento a tu nombre y pulsa **Avisar**.

## Qué conviene saber

- La web no pide clave: cualquiera que tenga el enlace puede ver y cambiar la lista, y enviar correos desde tu cuenta. Compártelo solo con tu equipo y no lo publiques. Los correos no incluyen el enlace, salvo que lo actives en **Avisos**.
- Una cuenta de Gmail normal puede enviar a 100 destinatarios al día, y una de Google Workspace a 1.500 ([límites de Google](https://developers.google.com/apps-script/guides/services/quotas)).
- La hora del envío usa la zona horaria que aparece en **Avisos** dentro de la web. Si no es la tuya, cámbiala en la configuración del proyecto de Apps Script.
- Los documentos se guardan en la pestaña "Pendientes" de la hoja. No cambies el orden de sus columnas.
- Si después cambias el código, publícalo en **Implementar > Administrar implementaciones**, editando la que ya existe con una versión nueva. Así el enlace no cambia.

## Si los correos llegan a spam

- Cada persona debe abrir el aviso en spam y marcarlo como **No es spam**, y agregar a sus contactos la cuenta que los envía.
- Deja apagada la opción **Incluir el enlace a esta lista en los correos**. Los enlaces a `script.google.com` se han usado en [campañas de phishing](https://cofense.com/blog/behind-the-script-unmasking-phishing-attacks-using-google-apps-script), y eso puede perjudicar a los tuyos.
- Mientras pruebas, evita enviar muchos avisos iguales seguidos.

## Si ya tenías instalada una versión anterior

Reemplaza el contenido de los dos archivos, `Codigo.gs` e `Index.html`, y guarda. Tienen que ser ambos, porque cambian juntos. Después entra en **Implementar > Administrar implementaciones**, edita la que ya existe y elige **Nueva versión**. La lista y el enlace se conservan.
