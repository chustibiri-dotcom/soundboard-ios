# Botonera: diseño

## Qué es y para qué

Una botonera de sonidos para iPhone y iPad: se toca un botón y suena al instante.
Trae sonidos de serie, permite buscar más en bancos de sonidos y crear efectos
nuevos con la API de Venice. Tiene que poder usarla cualquiera sin explicación.

**Lo haría fracasar** (aunque técnicamente funcione): que un botón no suene o
tarde, que haya que configurar algo antes de poder usarla, o perder los sonidos
que el usuario ha metido.

## Decisiones

| Tema | Decisión | Por qué |
|---|---|---|
| Formato | Web app instalable (PWA), sin compilación ni dependencias en marcha | Sirve igual en iPhone y iPad, no necesita App Store, Mac ni cuenta de desarrollador |
| Alojamiento | Cualquier web estática con https (GitHub Pages) | No hay servidor propio que mantener |
| Clave de Venice | La escribe el usuario en la app; se guarda solo en su dispositivo | Nunca está en el código ni en el repositorio |
| Audio | Web Audio, con `<audio>` como plan B | Arranque inmediato, volumen por botón, bucles sin corte |
| Añadir sonidos | Un solo «+» con cuatro caminos: buscar, crear con IA, grabar, archivo | Un único sitio que recordar |
| Bancos | Una biblioteca CC0 de 522 sonidos que viene con la app, Freesound (con clave gratuita), Freesound vía Openverse (sin clave, 10 búsquedas al día) y Wikimedia Commons | Siempre hay resultados, incluso sin claves y sin conexión |
| Sonidos de serie | Solo de licencia libre (CC0 y CC BY) | Los creados con IA no se pueden repartir: ElevenLabs prohíbe distribuirlos sueltos o en colecciones. Los hechos con la clave del usuario van aparte, en una copia `.botonera` para sus dispositivos |
| Modelo de sonido y de voz | Lo elige el usuario de la lista `/models`, con precio y para qué viene bien; hay uno recomendado (ElevenLabs para efectos, Gemini Flash para frases). Si el elegido desaparece, se dice y no se cambia por otro sin avisar | Los identificadores cambian cada pocas semanas, y no todos cuestan ni suenan igual |
| Modelo que prepara el encargo | DeepSeek Flash más reciente, luego Gemma, siempre sin versiones «uncensored» y por debajo de 0,001 $. No se elige | En una comparación de diez modelos con ocho encargos, estas dos familias pusieron los mejores nombres e iconos en 1 o 2 segundos |
| Frases | Español o inglés, veinte maneras de decirlo, un campo libre, acento y voz. Solo se enseña lo que el modelo elegido va a cumplir | Se escucharon con un juez automático, a ciegas, los modelos de Venice: solo Gemini obedece a cualquier indicación. Sin decirle el acento, el español le sale americano: por eso siempre se le dice de dónde es quien habla |
| Versiones | Se comparan en la propia hoja y en el tablero queda solo la marcada | Con la IA casi nunca vale la primera, y así no se llena «Mis sonidos» de descartes |
| Idioma | Se busca en español y la app traduce al inglés | Los bancos están etiquetados en inglés |

### Alternativas descartadas

- **App nativa (Swift):** mejor integración, pero exige Mac, Xcode y cuenta de
  desarrollador de pago para instalarla de forma estable.
- **Solo un artefacto de Claude:** se abre al momento, pero su política de
  seguridad bloquea las llamadas a Venice y a los bancos. Sirve de vista previa.
- **Servidor intermedio para la clave:** ocultaría la clave, pero obliga a
  mantener y pagar un servidor para una app personal.

## Cómo se usa

- **Pantalla única.** Arriba, un visor con el nivel de sonido y las pestañas
  (Favoritos, categorías, Mis sonidos). En el centro, los botones. Abajo, al
  alcance del pulgar: volumen, «Parar todo» y «+».
- **Tocar** lanza el sonido. Los efectos cortos vuelven a empezar si se tocan otra
  vez; los bucles y los sonidos largos se paran. Se puede cambiar en cada botón.
- **Mantener pulsado «Parar todo»** apaga todo poco a poco.
- **Editar** permite ordenar arrastrando y abrir cada botón: nombre, icono, color,
  volumen, bucle, recorte, favorito y eliminar.
- **Crear con IA, un sonido:** se describe en español. La app prepara la
  descripción en inglés, el nombre, el icono y la duración, enseña el precio y
  mete el botón en «Mis sonidos».
- **Crear con IA, una frase:** se escribe y se elige cómo se dice. En inglés se
  puede escribir en español: la traduce y enseña lo que ha dicho.
- **Otra versión:** suena al llegar y se compara con las anteriores. Desde la hoja
  de un botón hecho con IA se puede pedir otra: se abre con todo como estaba.
- **Copia:** un archivo con todos los sonidos propios, para pasarlos por AirDrop
  del iPhone al iPad.

## Reglas que no se ven

- Todos los sonidos se igualan de volumen (LUFS) al entrar, sin clip.
- Se recorta el silencio inicial para que el botón responda al momento.
- Un trabajo encolado en Venice ya está cobrado: se guarda su identificador y se
  sigue consultando aunque se cierre la app; nunca se vuelve a encolar solo.
- Las frases que se dicen al momento no dejan recibo: el botón no aparece en el tablero
  hasta que ha llegado su sonido, para que no pueda quedar uno mudo.
- Cada botón hecho con IA recuerda con qué se pidió (texto, idioma, manera, acento y voz).
- Cada sonido guarda autor, licencia y enlace. «Créditos» los enseña.
- Venice manda a veces la lista de modelos sin los de efectos: se pregunta hasta tres
  veces y nunca se recuerda una lista a medias.
- Wikimedia, si está saturada, contesta 200 con un error dentro: no es «sin resultados».
- Si iOS no contesta al abrir los sonidos guardados, la app arranca sin ellos a los 4
  segundos, avisa y ofrece reintentar. En ese estado no escribe ni borra nada.
- Nada de terceros en el código: la política de contenido (CSP) solo permite
  conectar con Venice y los bancos.

## Riesgos de iOS que condicionan el motor

- El interruptor de silencio calla Web Audio salvo que la sesión sea `playback`.
- Al volver de segundo plano el contexto de audio puede quedarse mudo: se
  recrea en el siguiente toque.
- iOS 26.0 y 26.1 tienen un fallo conocido con el audio de las apps de la
  pantalla de inicio (WebKit 291892 y 295518). Si el reloj de audio no avanza, se
  pasa a `<audio>` y se avisa.
- El almacenamiento de Safari y el de la app instalada son distintos: primero se
  instala y luego se añaden sonidos y claves.

## Módulos

| Archivo | Responsabilidad |
|---|---|
| `js/pad.js` | Qué es un botón: campos, límites y zona de bucle |
| `js/pcm.js` | Cálculos sobre muestras: silencio, volumen, bucle, onda, WAV |
| `js/translate.js` | Español → inglés para efectos de sonido |
| `js/icons.js` | Iconos y elección automática según el nombre |
| `js/banks.js`, `js/finder.js` | Un buscador por banco con el mismo resultado; qué bancos se consultan y cuándo |
| `js/venice.js`, `js/maker.js` | Hablar con Venice; crear un botón de principio a fin sin pagarlo dos veces |
| `js/ai.js` | Convertir lo que pide el usuario en un encargo: descripción, traducción, nombre, icono y precio |
| `js/models.js`, `js/voices.js` | Qué modelos sirven para cada cosa y qué admiten; idiomas, maneras de decirlo, acentos y voces |
| `js/importer.js`, `js/recorder.js` | Medir y guardar un sonido nuevo; grabar con el micrófono |
| `js/board.js` | Qué botones se ven, en qué orden y con qué ajustes |
| `js/backup.js` | Empaquetar y leer la copia |
| `js/store.js` | IndexedDB y ajustes |
| `js/sounds.js`, `js/player.js`, `js/preview.js` | Sonidos ya abiertos en memoria; lanzar un botón; escuchar un resultado antes de añadirlo |
| `js/press.js`, `js/layout.js` | Distinguir tocar de deslizar; tamaño de los botones según la pantalla |
| `js/engine.js` | Reproducir, parar, nivel, recuperación en iOS |
| `js/app.js`, `js/ui/*.js` | Unir las piezas; parrilla, hojas y avisos |
| `sw.js`, `js/offline.js` | Funcionar sin conexión |
| `herramientas/` | `preparar.mjs` pone al día `sw.js` antes de publicar; `servir.mjs` la abre en el ordenador |

## Formato de la copia (`.botonera`)

`BOTONERA`, versión (4 bytes), tamaño del índice (4 bytes), índice JSON y los audios
seguidos. No incluye claves. Al cargarla se suma a lo que hay, sin pisar nada.

## Fuera de alcance

Cuentas de usuario, sincronización automática entre dispositivos, edición de
audio más allá de recortar, y publicar en la App Store.
