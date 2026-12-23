# Instalar la web de avisos

Hazlo desde la cuenta de Google que enviará los correos. Solo se hace una vez.

1. Crea una hoja de cálculo vacía en https://sheets.new y ponle un nombre.
2. En la hoja, abre **Extensiones > Apps Script**.
3. Borra lo que aparece en `Código.gs` y pega todo el contenido de `Codigo.gs`.
4. Con el botón **+** junto a "Archivos", agrega un archivo **HTML** llamado `Index` (con I mayúscula, sin `.html`). Borra su contenido, pega el de `Index.html` y guarda.
5. En la barra superior elige la función `instalar` y pulsa **Ejecutar**. Google pedirá permiso para usar tus hojas de cálculo, enviar correo y programar el envío diario. Como el código es tuyo y no está verificado por Google, puede aparecer una advertencia: entra en la configuración avanzada para continuar.
6. Pulsa **Implementar > Nueva implementación**, elige el tipo **Aplicación web**, que se ejecute como **tú** y que tenga acceso **cualquier usuario**. Pulsa **Implementar**.
7. Abre una vez la dirección terminada en `/exec`. Te pedirá la clave, y es normal.
8. Vuelve a la hoja, recárgala y abre el menú **Avisos > Ver enlace para el equipo**. Ese enlace ya incluye la clave.

Para probar, agrega un documento a tu nombre y pulsa **Avisar**.

## Qué conviene saber

- Quien tenga el enlace del equipo puede ver y cambiar la lista, y enviar avisos desde tu cuenta. No lo publiques. Los correos de aviso también lo incluyen.
- Una cuenta de Gmail normal puede enviar a 100 destinatarios al día, y una de Google Workspace a 1.500 ([límites de Google](https://developers.google.com/apps-script/guides/services/quotas)).
- La hora del envío usa la zona horaria que aparece en **Avisos** dentro de la web. Si no es la tuya, cámbiala en la configuración del proyecto de Apps Script.
- Los documentos se guardan en la pestaña "Pendientes" de la hoja. No cambies el orden de sus columnas.
- Si después cambias el código, publícalo en **Implementar > Administrar implementaciones**, editando la que ya existe con una versión nueva. Así el enlace no cambia.
