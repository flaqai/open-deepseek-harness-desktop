[Repositorio espejo en CNB](https://cnb.cool/hecoococ/open-deepseek-harness-desktop)

<p align="center"><img src="../../apps/desktop/src/icon.png" width="112" alt="Icono de Open DeepSeek Harness Desktop"></p>

# Open DeepSeek Harness Desktop

<p align="center"><strong>🎉 ¡Enhorabuena! La interfaz de este proyecto ya está disponible en español.</strong></p>

<p align="center"><strong>La edición comunitaria de escritorio de DeepSeek Harness, lista para usar y con dependencias más seguras</strong></p>

Idiomas: [简体中文](../../README.md) · [English](README.en.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · Español · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt-BR.md)

> [!IMPORTANT]
>
> **[v0.4.0-alpha.1 ya está disponible](https://github.com/flaqai/open-deepseek-harness-desktop/releases/tag/odsh-v0.4.0-alpha.1)** · [CNB](https://cnb.cool/hecoococ/open-deepseek-harness-desktop/-/releases/tag/odsh-v0.4.0-alpha.1) · [SHA256SUMS](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/SHA256SUMS)
>
> [DeepSeek Harness `dsh-v0.4.0-alpha.1`](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.0-alpha.1) · Compatible con DeepSeek 4.1-1017 (DeepSeek-V4.1-Flash, actualización 1017).

Open DeepSeek Harness Desktop es una distribución independiente y mantenida por la comunidad de [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness). Los instaladores incluyen Node.js, pnpm y el runtime de Harness, de modo que puedes configurar modelos, ejecutar sesiones de programación, inspeccionar la ejecución, administrar plugins y Skills, y conectar herramientas externas o bots IM sin preparar un entorno de desarrollo.

> [!NOTE]
>
> Este repositorio no es un producto oficial de DeepSeek. Sigue en fase preliminar y pueden evolucionar el formato de datos, las políticas de compatibilidad y la instalación.

## Novedades de 0.4.0-alpha.1

- Integra la versión 0.4.0-alpha.1 del proyecto original y permite usar varias carpetas por espacio de trabajo. Antes de la primera migración se guarda una copia de los datos esenciales. También se pueden incluir conversaciones y archivos adjuntos.
- El diagnóstico permite exportar datos sin información sensible o abrir el asistente de reparación en modo seguro. Las estadísticas de uso están desactivadas por defecto en el escritorio y en la web.
- Windows ARM64 cuenta con un instalador nativo y un ZIP portátil. Las actualizaciones dentro de la aplicación conservan la arquitectura actual.

## Funciones principales actuales

- **Ajustes personalizados de la comunidad**: pulsación prolongada para reordenar, mover entre grupos y crear o plegar grupos propios; cambia por separado el tamaño del diálogo centrado y de la barra lateral, o restaura sus dimensiones predeterminadas.
- **Ortografía local y acciones contextuales**: los campos editables ofrecen deshacer, rehacer, cortar, copiar, pegar, seleccionar todo y sugerencias ortográficas. El texto seleccionado se puede copiar, citar en la conversación actual o usar para preguntar en una conversación nueva o lateral, sin enviarlo automáticamente.
- **Imágenes generadas debajo de las respuestas**: las rutas locales de imágenes que se puedan resolver aparecen como miniaturas bajo la respuesta, con acciones para previsualizar o mostrar en el gestor de archivos, sin buscar en la traza de ejecución.
- Playwright MCP y Chrome DevTools MCP vienen incluidos y usan Chrome o Chromium local. Computer Use integrado utiliza los permisos del sistema.
- **9 idiomas de interfaz integrados**: chino simplificado, inglés, japonés, coreano, alemán, francés, español, portugués (Brasil) y ruso. Se pueden cambiar desde Ajustes sin instalar un plugin de idioma.
- Espacio de conversación con ancho ajustable, navegación por turnos, uso exacto de Token y cola de envío.
- Importación a un entorno independiente, uso compartido de un directorio existente o inicio desde cero.
- Descubrimiento de plugins con catálogo real, categorías, estado local e instalación directa.
- Diagnóstico previo al arranque, ejercicios, cuarentena y recuperación para pnpm, Cordis y Loader.
- Navegación de Ajustes desplazable, reordenable y persistente.
- Distribuciones nativas e integración de escritorio para Windows, macOS y Linux.

## Espacio de conversación con IA

Las respuestas terminadas pueden plegar el proceso y el System Prompt. Se puede ajustar el ancho y el tamaño del texto; las tablas Markdown escalan con el contenido, y la navegación compacta por turnos, el uso exacto de Token por respuesta y el resaltado continuo del código facilitan revisar conversaciones largas.

El historial usa tarjetas que distinguen respuestas completadas, canceladas e interrumpidas. Los borradores se conservan al cambiar de sesión y es posible añadir el siguiente mensaje a la cola mientras una sesión continúa. Las imágenes aparecen inmediatamente mientras la compresión y la subida siguen en segundo plano; también se admiten imágenes en la traza, archivos locales subidos y referencias de archivo o sesión que sobreviven a la edición del texto cercano.

## Primer inicio y entornos de datos independientes

En el primer inicio, el cliente comprueba el directorio oficial predeterminado ~/.dsh. Si no existe o no es compatible, puedes seleccionar manualmente otro directorio admitido o crear un entorno vacío propiedad de Desktop.

### Importar a un entorno independiente

Copia configuración, credenciales, sesiones, información de espacios de trabajo, presets de Agent, Skills y estado de conexiones sin modificar el origen. No copia Profiles, node_modules, archivos de bloqueo, runtimes de plugins, registros de cuarentena o salud ni identificadores anónimos. Los plugins se reinstalan en el Profile de Desktop y los cambios posteriores quedan separados del CLI/Web oficial. Al crear una copia independiente desde la edición oficial o comunitaria, también se copian los archivos adjuntos de las sesiones de `attachments/v1`. Los adjuntos que faltan no se añaden automáticamente a los directorios existentes.

### Reutilizar una configuración del escritorio comunitario

El directorio oficial ~/.dsh solo se puede importar a un entorno independiente. Los directorios con la identidad de este producto o un registro válido de una versión anterior se pueden reutilizar directamente. Si una carpeta antigua contiene datos DSH reconocibles pero carece de ambos registros, la aplicación pide confirmar que procede de una versión antigua de Open DeepSeek Harness Desktop. Las identidades dañadas o explícitamente ajenas se siguen rechazando para evitar cargar Profiles o plugins incompatibles sin aviso.

### Empezar desde cero

Crea un directorio independiente y vacío sin leer ni importar configuración, sesiones o plugins existentes.

### Elegir un directorio de datos independiente

Tanto **Importar a un entorno independiente** como **Empezar desde cero** permiten elegir antes de continuar entre la ubicación administrada predeterminada y una carpeta vacía personalizada. Esa carpeta se convierte en la raíz de datos independiente del cliente; el origen no se modifica ni se sincroniza. En Windows, las sesiones, los Profiles de plugins y otros datos crecientes pueden guardarse en D: u otra unidad no perteneciente al sistema para reducir la presión sobre C:.

En **Ajustes → Ajustes generales** puedes volver a abrir el selector de directorios para reutilizar un directorio verificado de la edición de escritorio de la comunidad, importar datos o empezar de cero. El directorio oficial `~/.dsh` solo aparece como origen de importación. El cambio se aplica al reiniciar. Si el entorno de inicio define `DSH_HOME`, se oculta el botón para cambiar de directorio.

Después, el asistente permite configurar la API Key del modelo, conectar el acceso desde el teléfono, preparar bots IM como WeChat o Feishu y conectar Codex opcionalmente. Todos los pasos se pueden omitir y completar más tarde en Ajustes.

## Descubrimiento, instalación y actualización de plugins

«Explorar plugins» consulta el catálogo real de Plugin Marketplace, no una lista fija. Las vistas populares y por categoría muestran Stars, descargas de los últimos 30 días y el estado de instalación local. Los plugins se pueden instalar mediante el flujo controlado o abrir en el mercado completo para consultarlos y administrarlos.

El catálogo se guarda durante 24 horas después de una consulta correcta, por lo que cambiar de categoría no vuelve a descargarlo; el usuario puede forzar una actualización. El estado instalado se obtiene por separado cada vez que se abre la ventana. Los fallos de red muestran la causa real y, si existe una caché antigua, permiten seguir explorando con una advertencia. Los plugins locales conservan información verificable del paquete o repositorio, de modo que el mercado puede identificar el origen en línea y ofrecer **Restaurar**; el origen local no se actualiza directamente y debe restaurarse como versión en línea para participar en las comprobaciones normales.

## Selección y restauración de plugins importados

La importación independiente copia la configuración y una lista de restauración, pero nunca adopta el antiguo node_modules. La pantalla muestra estos estados:

- **Proporcionado por el cliente**: un preset incluido ya satisface el plugin.
- **Comprobando**: el origen se resuelve en un directorio temporal sin tocar el Profile activo.
- **Disponible en línea**: puede reinstalarse con el pnpm incluido.
- **Origen en línea no disponible**: no existe el paquete, repositorio o Git ref.
- **No se puede comprobar temporalmente**: desconexión, tiempo agotado, autenticación o límite de solicitudes; se puede reintentar.

Si el origen en línea no está disponible, el usuario puede elegir un directorio fuente o un .tgz. El cliente valida nombre del paquete, rutas del archivo, manifest y tamaño; los directorios se vuelven a empaquetar con scripts de ciclo de vida desactivados. Toda restauración pasa por permisos de compilación, diagnóstico de dependencias compartidas y cuarentena cuando sea necesaria. Nunca se copia el node_modules antiguo ni se ejecutan directamente direcciones con credenciales o especificaciones desconocidas.

<p align="center"><img src="../../assets/readme/imported-plugin-restore-zh.png" width="900" alt="Comprobación de origen y restauración local de plugins importados"><br><sub>Estado del origen, restauración en línea y restauración local protegida</sub></p>

## Diagnóstico superreforzado

Los plugins de terceros comparten el proceso Node.js y el grafo de servicios Cordis del Host. Una dependencia transitiva, la forma en que pnpm crea enlaces o una entrada antigua del Loader puede provocar llamadas de herramientas vacías, errores .prepare o una lista de plugins ausente antes incluso de que Ajustes pueda abrirse.

Por eso el diagnóstico vive en la composición del Profile y en el arranque, no en otro plugin ordinario. Antes de ejecutar código de terceros lee el manifest, pnpm-lock.yaml, los ajustes del Workspace, el orden de Bundles, el grafo instalado real y el runtime compartido de la instalación actual.

### De la cuarentena al arrancar a una reparación accionable

La protección abarca el arranque y la interfaz principal: primero identifica y retira el plugin incompatible, después informa con claridad de lo aislado y finalmente muestra la causa, la versión original y acciones concretas para actualizar o desinstalar.

<p align="center"><img src="../../assets/readme/diagnostics-startup-quarantine-zh.png" width="900" alt="Aislamiento de dsh-font incompatible durante el arranque"><br><sub>Detectar y aislar un plugin incompatible durante el arranque</sub></p>

<p align="center"><img src="../../assets/readme/diagnostics-quarantine-notice-zh.png" width="900" alt="Aviso de plugins aislados tras el arranque"><br><sub>Entrar con seguridad y mostrar exactamente qué se aisló</sub></p>

<p align="center"><img src="../../assets/readme/diagnostics-repair-guidance-zh.png" width="900" alt="Causa y acciones de reparación en Diagnóstico"><br><sub>Mostrar causa, versión, origen anterior y opciones de recuperación</sub></p>

Los Context, Service y Symbol de Cordis dependen de la identidad física del módulo, no solo de su versión. Dos copias de @deepseek-ai/cordis o dsh-tools con la misma versión pero distinto real path siguen siendo instancias JavaScript diferentes. La inspección recorre cada plugin raíz, sus dependencias directas y transitivas, rangos declarados y rutas finales; los peerDependencies válidos no se marcan como error.

Se comprueban los singletons compartidos del Host, la coherencia entre Profile y lockfile, Bundles huérfanos o duplicados, plugins fantasma, el Store de pnpm, instalaciones incompletas, allowBuilds, permisos de prepare y configuración de deduplicación peer.

El orden de reparación es **inspección de solo lectura → convergencia sin pérdida → instalar solo lo necesario → volver a comprobar real paths → cuarentena si hace falta**. Un Profile sano no ejecuta pnpm. Los overrides administrados link: solo se usan cuando el rango es compatible y nunca reducen minimumReleaseAge ni anulan allowBuilds: false. Un comando pnpm correcto no basta: el arranque continúa únicamente cuando las rutas físicas y el Loader vuelven a ser coherentes.

Si la convergencia no puede demostrarse segura, solo se retira el plugin raíz responsable de las dependencias activas y del orden de Bundle. Se conservan su especificación, versión, cadena, motivo y fecha. La cuarentena termina únicamente cuando el paquete ha salido físicamente del Profile, los Host compartidos apuntan a las copias canónicas y la reinspección es correcta. El objetivo es explicar quién falló, por qué, qué protección se aplicó y cuál es el siguiente paso.

Diagnóstico muestra el plugin responsable, su versión, el motivo de la cuarentena y un resumen de la cadena de dependencias. El usuario puede volver a enlazar y recuperar, aprobar el elemento de build identificado, buscar una actualización compatible en el mercado o desinstalar por completo. El plugin solo vuelve al runtime después de superar de nuevo la inspección.

### Centro de ejercicios de diagnóstico

Las versiones de desarrollo e instalada incluyen muestras sin conexión que reproducen copias Host duplicadas, Bundles huérfanos, módulos ausentes, Patch inválidos, Loader duplicados, fallos de ciclo de vida, permisos de build bloqueados y reparaciones interrumpidas. Los escenarios seleccionados se ejecutan en orden y muestran el escenario y la fase actuales, los escenarios restantes, el resultado y la duración. El destino aislado no modifica el Profile del usuario; el modo avanzado con Profile real restaura y reinspecciona al terminar. Si no puede demostrar una recuperación limpia, no reinicia los plugins; guarda resúmenes JSON y de texto anonimizados y permite exportar el informe JSON.

<p align="center"><img src="../../assets/readme/diagnostics-lab-sandbox-zh.png" width="900" alt="Escenarios del entorno aislado de Diagnóstico"><br><sub>Entorno aislado: ensayar fallos sin modificar el Profile del usuario</sub></p>

<p align="center"><img src="../../assets/readme/diagnostics-lab-live-profile-zh.png" width="900" alt="Modo avanzado con Profile real"><br><sub>Profile real avanzado: verificar cuarentena, recuperación y reinspección</sub></p>

> [!CAUTION]
>
> No se garantiza que el ejercicio con el Profile real termine correctamente en esta versión. Haz una copia de seguridad de la configuración o usa un directorio de datos aislado antes de ejecutarlo, ya que existe un riesgo considerable de cierre inesperado. No uses este modo en producción. Si necesitas una prueba real, activa solo un escenario cada vez.

## Selección de texto y menú contextual

Al seleccionar texto de solo lectura en mensajes, resultados de herramientas, detalles o vistas previas aparece una barra horizontal. Al hacer clic derecho sobre la selección aparece un menú vertical redondeado.

- **Copiar**: guarda el texto seleccionado en el portapapeles del sistema.
- **Preguntar en una conversación nueva**: crea una conversación con la selección en el área oficial de citas, sin enviarla automáticamente.
- **Añadir a la conversación**: incorpora la selección al área de citas de la conversación actual y conserva el borrador.
- **Preguntar en una conversación lateral**: abre otra conversación en la barra lateral derecha con la selección citada, sin abandonar la conversación principal.

Los campos editables tienen un menú independiente con deshacer, rehacer, cortar, copiar, pegar, seleccionar todo y controles y sugerencias de ortografía local. Windows/Linux incluyen diccionarios; macOS usa el corrector del sistema. El texto no se envía a IA ni a servicios externos de corrección, y las respuestas de solo lectura no ofrecen acciones ortográficas que reescriban el original.

<p align="center">
  <strong>Barra de selección</strong><br>
  <img src="../../assets/readme/selection-toolbar-zh.png" width="900" alt="Barra horizontal tras seleccionar texto">
</p>

<p align="center">
  <strong>Menú contextual</strong><br>
  <img src="../../assets/readme/selection-context-menu-zh.png" width="900" alt="Menú vertical al hacer clic derecho">
</p>

## Experiencia de escritorio

- Ejecución en bandeja, salida completa y reinicio rápido desde la barra de menús de macOS o la bandeja de Windows/Linux.
- Notificaciones de fallo y recuperación, acceso al registro fijo de Harness y ayuda cuando el inicio tarda más de 15 segundos.
- Comprobación de Releases, progreso de descarga, validación de SHA256SUMS y apertura del instalador desde Ajustes generales.
- Registro y eliminación segura del comando dsh incluido en el PATH del sistema.
- Barra de título personalizada en Windows/Linux, comportamiento nativo de macOS y acceso limitado de escritura al portapapeles.
- Codex y Claude Code se instalan bajo demanda desde Ajustes → Herramientas externas, no se incluyen en el instalador.

### Plugins predefinidos

El instalador incluye diez presets incluidos como archivos locales con integridad verificada: Plugin Marketplace, dsh-im, `dsh-pocket`, `@agents-anywhere/dsh-bridge-next`, `@ychris12138/dsh-usage-stats`, `dsh-mermaid`, `dsh-whale-widget`, `@weibaohui/skills-management`, `@dsh-plugins/mcp-panel` y `dsh-context`. Agents Anywhere permanece desactivado hasta que el usuario lo habilita explícitamente. Smooth Stream no forma parte de los presets de inicio. `dsh-font` solo se incluye como muestra para los ejercicios de diagnóstico. Si el usuario desinstala un preset, el cliente no lo reinstala automáticamente.

#### Agradecimientos a los plugins predefinidos

Gracias a los autores y mantenedores de los diez presets incluidos actuales: [`dshmarket`](https://github.com/dsh-market/dsh-market), [`@xmanrui/dsh-im`](https://github.com/xmanrui/dsh-im), [`dsh-pocket`](https://github.com/shaobeichen/dsh-pocket), [`@agents-anywhere/dsh-bridge-next`](https://github.com/anywhere-labs/Agents-Anywhere/tree/main/dsh-bridge-next), [`@ychris12138/dsh-usage-stats`](https://github.com/Ychris12138/dsh-usage-stats), [`dsh-mermaid`](https://github.com/MrmoLabs/dsh-mermaid), [`dsh-whale-widget`](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget), [`@weibaohui/skills-management`](https://github.com/weibaohui/skills-management), [`@dsh-plugins/mcp-panel`](https://github.com/seanchen88/dsh-pluginHive/tree/0998f5ac4e730d6c709e0638441892dab172c57e/packages/mcp-panel), [`dsh-context`](https://github.com/bowenliang123/dsh-context). El panel MCP procede del subpaquete MCP de dsh-pluginHive. Este proyecto aporta la integración de escritorio y la distribución con integridad verificada; el código, los recursos, las licencias y el mantenimiento pertenecen a sus proyectos originales. También agradecemos a los mantenedores de Playwright MCP, Chrome DevTools MCP y Cua Driver las dependencias incluidas para estas capacidades. DSH Smooth Stream ya no es un preset de inicio actual; agradecemos igualmente su contribución anterior.

Las instalaciones y configuraciones existentes de Pocket se conservan al actualizar; Pocket se puede desinstalar manualmente desde la gestión de plugins.

<p align="center"><img src="../../assets/readme/preset-im-robot-zh.png" width="900" alt="Conectar bots de WeChat y otros servicios mediante dsh-im"><br><sub>Bots IM: WeChat, Feishu, DingTalk, WeCom, QQ, Slack, Telegram, Discord y WhatsApp</sub></p>

Durante una actualización sobre la instalación existente, el cliente compara el registro, la dependencia, el Bundle y la versión real del paquete. Solo actualiza de forma transaccional las versiones antiguas administradas por Desktop; conserva versiones de usuario más nuevas, fuentes personalizadas, eliminaciones explícitas y versiones fijadas por instantáneas. **Restaurar** solo es necesario para cambiar expresamente al origen registry en línea.

<p align="center"><img src="../../assets/readme/preset-plugin-restore-online-zh.png" width="900" alt="Restaurar presets locales como versiones en línea"><br><sub>Usa Restaurar cuando quieras cambiar al origen registry en línea</sub></p>

### Navegación de Ajustes personalizable

Mantén pulsada una entrada de Ajustes durante 200ms para reordenarla, moverla entre grupos o situarla de forma independiente. Los grupos personalizados se pliegan, los nombres largos se ajustan en varias líneas y los marcadores de inserción muestran el destino. Durante el arrastre las filas reservan espacio y después se guarda la distribución final. Arrastra los bordes del diálogo para cambiar su tamaño dentro de los límites, siempre centrado; un separador junto a la barra de desplazamiento ajusta el ancho lateral y el menú de Ajustes restaura las dimensiones predeterminadas. La barra solo se ensancha al situar el puntero en su columna y no sirve como tirador de tamaño. La cabecera permite abrir los registros y la configuración.

<p align="center"><img src="../../assets/readme/settings-navigation-reorder-zh.png" width="900" alt="Ejemplo de una interfaz anterior; la actual permite arrastrar con pulsación prolongada, agrupar y cambiar el tamaño"><br><sub>Ejemplo de una interfaz anterior; la actual permite arrastrar con pulsación prolongada, agrupar y cambiar el tamaño</sub></p>

### Capacidades experimentales

**Ajustes → Herramientas y capacidades** ofrece Browser Use, Computer Use y Auto review. El instalador incluye los conectores y dependencias de Playwright MCP, Chrome DevTools MCP para configurarlos sin conexión; otros backends como Stagehand y Cua Driver MCP se instalan bajo demanda. La configuración inicial solo selecciona Playwright si hay un navegador local disponible y no existe una elección previa. Se conservan las elecciones y desactivaciones explícitas, y los servicios solo se inician para las sesiones correspondientes. El control nativo requiere activación explícita y permisos del sistema; si falta Chrome/Chromium local, se muestra una indicación para instalarlo. Estas capacidades siguen siendo experimentales. Computer Use integrado está activado por defecto en macOS y Windows. Se puede desactivar en los ajustes de plugins integrados. Los controladores existentes se siguen usando si están habilitados y disponibles.

## Temas y fondos

Admite sistema, claro, oscuro y ocho temas de producto, ocho ilustraciones incluidas y fondos PNG/JPEG/WebP locales. Las imágenes personalizadas permanecen en el almacenamiento local del navegador y no se envían al modelo.

<table><tr><th width="50%">Temas</th><th width="50%">Fondos</th></tr><tr><td align="center"><img src="../../assets/readme/theme-settings-en.png" alt="Ajustes de temas"></td><td align="center"><img src="../../assets/readme/background-settings-en.png" alt="Ajustes de fondos"></td></tr></table>

## Descargar e instalar

Descarga el archivo apropiado desde [GitHub Releases](https://github.com/flaqai/open-deepseek-harness-desktop/releases/tag/odsh-v0.4.0-alpha.1).

| Sistema | Arquitectura | Paquete |
| --- | --- | --- |
| macOS | Apple Silicon arm64 | DeepSeek-Harness-macos-arm64.dmg |
| macOS | Intel x64 | DeepSeek-Harness-macos-x64.dmg |
| Windows | x64 | [`DeepSeek-Harness-windows-x64.exe`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-x64.exe) / [`.zip`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-x64.zip) |
| Windows | arm64 | [`DeepSeek-Harness-windows-arm64.exe`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-arm64.exe) / [`.zip`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-arm64.zip) |
| Linux | Debian / Ubuntu x64 | DeepSeek-Harness-linux-x64.deb |
| Linux | Fedora / RHEL x64 | DeepSeek-Harness-linux-x64.rpm |

Verifica los archivos con SHA256SUMS. Las compilaciones de macOS usan firma ad-hoc y no están notarizadas; si Gatekeeper las bloquea, usa **Ajustes del sistema → Privacidad y seguridad → Abrir igualmente**. Windows puede mostrar una advertencia de reputación para una compilación nueva o sin firma.

Si la Release elegida ofrece `DeepSeek-Harness-windows-x64.zip` o `DeepSeek-Harness-windows-arm64.zip`, extrae el archivo completo en una carpeta independiente y ejecuta `Open DeepSeek Harness Desktop.exe`. La versión ZIP no requiere instalación ni crea registros de instalación ni registra PATH automáticamente. La configuración y el historial permanecen en el directorio de datos de usuario habitual y no se trasladan con la carpeta ZIP. No extraigas el ZIP sobre una instalación existente. La versión publicada 0.2.2-rc.5 también incluye un ZIP de Windows.

Borrar manualmente la carpeta del programa anterior puede dejar registros que bloquean la reinstalación. La herramienta general de reparación está en [`tools/windows-install-repair/`](../../tools/windows-install-repair/README.md); las compilaciones de Windows que la incluyen también la proporcionan en `resources/support/windows-install-repair/` dentro de la carpeta del programa. Verifica los registros de esta aplicación y, tras tu confirmación, los respalda antes de repararlos; no elimina configuración, historial ni archivos del programa.

## Ejecutar desde el código fuente

Instala Node.js ^22.19.0 o 24+ y pnpm 11.7.0:

    git clone https://github.com/flaqai/open-deepseek-harness-desktop.git
    cd open-deepseek-harness-desktop
    pnpm install
    pnpm run build
    pnpm run dev:desktop

Para iniciar solo la versión web desde el código fuente, usa `pnpm dsh web`. La versión web usa `DSH_HOME`, normalmente `~/.dsh` si no se ha definido. La aplicación de escritorio instalada usa el directorio seleccionado actualmente. Los datos importados no se sincronizan con el origen.

## Seguridad, comunidad y licencia

El renderer desactiva la integración de Node y activa context isolation y el sandbox de Chromium. La navegación se limita al origen loopback exacto de Harness y no existe un bridge genérico para comandos, archivos o URL arbitrarias. Guarda las API Key mediante el servicio de credenciales de Harness.

- [Guía de usuario](../../docs/user/guide/index.md), [guía de plugins](../../docs/user/develop/framework/index.md), [guía de Skills](../../docs/subsystems/skills.md)
- Errores y propuestas: [GitHub Issues](https://github.com/flaqai/open-deepseek-harness-desktop/issues)
- Proyecto original: [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)

Open DeepSeek Harness Desktop se publica bajo la [Licencia MIT](../../LICENSE). Consulta [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md) para las licencias de terceros.

## Friends

- [DSHFind](https://dshfind.com/zh) — comunidad china de aprendizaje y recursos de DeepSeek Harness.
