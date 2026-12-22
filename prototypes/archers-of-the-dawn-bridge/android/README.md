# Archers of the Dawn Bridge para Android

Este proyecto de Kotlin abre el nivel 1 en un WebView a pantalla completa. Gradle empaqueta los archivos de la versión web del directorio superior en cada compilación. El APK funciona sin conexión y guarda las recompensas en el almacenamiento de la app.

## Compilar

Abre este directorio en Android Studio. Utiliza JDK 17 y, en SDK Manager, instala **Android SDK Platform 35** y **Android SDK Build-Tools 35.0.0**. Después de sincronizar Gradle, ejecuta desde este directorio:

```bash
./gradlew assembleDebug
```

En Windows, usa `.\gradlew.bat assembleDebug`. El archivo se genera en `app/build/outputs/apk/debug/app-debug.apk`.

## Instalar y jugar

Necesitas un teléfono con Android 8.0 o posterior. Copia el APK al teléfono y ábrelo desde la app Archivos. Si Android te pide autorizar la instalación desde esa app, puedes habilitarla para esta instalación. La copia también se puede hacer por USB en modo **Transferencia de archivos**.

Deja una sola APK de entrega en `reports`, con el nombre `Archers of the Dawn Bridge <versión>.apk`. Publica cada versión con el identificador `com.archersofthedawnbridge.game`, un `versionCode` creciente y la misma clave de firma. Instala cada versión sobre la anterior para conservar el progreso, las recompensas y la puntuación. Si existe `.android-user/debug.keystore` en este directorio, Gradle la usa para firmar las compilaciones de depuración.

El nombre que aparece en Android incluye la versión instalada. **Configuración → Compartir juego** usa ese mismo nombre para el archivo APK.

Para probar el nivel, abre **Archers of the Dawn Bridge**, arrastra a las arqueras y comprueba cómo se sienten la carga de hienas y la esquiva del ogro. Tras ganar, guarda una recompensa y vuelve a abrir la app para comprobar que la conservó.
