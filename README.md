# Botonera

Botonera de sonidos para iPhone y iPad. Se toca un botón y suena.

- **106 botones de serie** en siete pestañas: concurso, humor, animales, naturaleza, casa y calle, magia y acción, avisos.
- **Buscador** que añade sonidos nuevos: una biblioteca de 522 sonidos libres que viene con la app, Freesound y Wikimedia. Se escribe en español.
- **Crear con IA** (con tu clave de Venice): se describe un sonido, o se escribe una frase y la app la dice, en español o en inglés. Hay veinte maneras de decirla, o la que escribas («como un pirata cansado»), y se eligen el acento, la voz y el modelo.
- También se puede **grabar** con el micrófono y **cargar archivos**.

## Ponerla en el iPhone y el iPad

La app es una web. Hace falta que esté publicada en una dirección `https://`.

### 1. Publicarla en GitHub Pages (una sola vez)

1. En este repositorio: *Settings → Pages → Build and deployment → Deploy from a branch*, rama `main`, carpeta `/ (root)` y *Save*.
2. A los pocos minutos estará en <https://chustibiri-dotcom.github.io/soundboard-ios/>.

### 2. Instalarla (en cada dispositivo)

1. Abre esa dirección en Safari.
2. Toca *Compartir* y *Añadir a pantalla de inicio*.
3. Ábrela desde el icono.

Instálala **antes** de añadir sonidos o claves: lo que se guarda en Safari no pasa a la app instalada.
La primera vez déjala abierta un par de minutos con wifi. Guarda unos 22 MB de sonidos y después funciona sin conexión.

## Las claves

Las dos se ponen en *Ajustes*. Se guardan solo en ese dispositivo, viajan únicamente a su servicio y no entran en las copias.

**Venice** (para crear con IA)
1. Entra en [venice.ai → Ajustes → API](https://venice.ai/settings/api).
2. Crea una clave de tipo *Inference Only* con un **límite de gasto** (*Epoch Consumption Limits*). Así, si alguien la consiguiera, el daño tiene tope.
3. Pégala en la app. Con los modelos recomendados, un efecto cuesta 1 o 2 céntimos de dólar y una frase, menos de 1 (diciembre de 2026). La app enseña el precio antes de crear.

Lo que crees es para tu uso, y cada modelo tiene sus condiciones. Las [de ElevenLabs](https://elevenlabs.io/creative-terms), que es el recomendado para los efectos, no permiten repartir los sonidos sueltos ni en colecciones, así que **no los subas a este repositorio**. Por eso el paquete «Sonidos con Venice» va en un archivo aparte, que se carga en cada dispositivo con *Ajustes → Cargar copia*.

**Elegir el modelo de IA**: está abajo del todo en *Con IA → Modelo*. Cada uno sale con su precio y con lo que hace mejor, y la app recuerda tu elección para sonidos y frases por separado. La lista es la que Venice ofrece en ese momento: si añade un modelo que sirva, aparece solo.

**Cómo dicen las frases los modelos**: Gemini, el recomendado, hace caso a casi todo, también a lo que escribas y a los acentos. ElevenLabs v3 y v4 entienden las maneras más comunes. Los demás leen a su manera, y la app no enseña lo que no van a cumplir. Rapear, de momento, sale a ratos.

**Freesound** (gratis, para uso personal)
1. Crea una cuenta en [freesound.org](https://freesound.org/home/register/).
2. Pide una clave en [freesound.org/apiv2/apply](https://freesound.org/apiv2/apply).
3. Copia el código de la columna *Client secret/Api key* y pégalo en la app.

Todas las páginas de `chustibiri-dotcom.github.io` comparten origen: si publicas ahí otra web tuya, esa web podría leer lo que guarda esta. No publiques en esa cuenta código de terceros que no conozcas.

## Uso

| Quiero… | Cómo |
|---|---|
| Lanzar un sonido | Tócalo. Los cortos vuelven a empezar si los tocas otra vez; los largos y los que se repiten se paran |
| Callar todo | *Parar todo*. Si lo mantienes pulsado, se apaga poco a poco |
| Añadir un sonido | *Añadir* y elige: buscar, con IA, grabar o archivo |
| Que diga una frase | *Añadir → Con IA → Una frase*. Escríbela, elige cómo la dice y toca *Crear*. Si eliges *Inglés* y la escribes en español, la traduce |
| Elegir entre varias versiones | Lo que creas suena al llegar. *Otra versión* hace otra, y en *Mis sonidos* se queda la que marques |
| Repetir algo hecho con IA | *Editar*, tócalo y *Otra versión con IA*: se abre como lo pediste |
| Cambiar un botón | *Editar* y tócalo: nombre, color, icono, volumen, recorte, repetición, favorito |
| Ordenar | *Editar* y arrastra |
| Pasar mis sonidos al iPad | *Ajustes → Guardar copia*, envíala por AirDrop, y en el iPad *Ajustes → Cargar copia* |

### Si no se oye

1. Sube el volumen con los botones laterales mientras suena algo y mira si hay un altavoz Bluetooth conectado.
2. *Ajustes → ¿No se oye? → Reiniciar el sonido y probar*.
3. Activa ahí mismo el *Modo compatible*. iOS 26.0 y 26.1 tienen fallos conocidos con el sonido de las apps de la pantalla de inicio ([291892](https://bugs.webkit.org/show_bug.cgi?id=291892), [295518](https://bugs.webkit.org/show_bug.cgi?id=295518)).

## Para quien toque el código

Sin compilación ni dependencias: HTML, CSS y módulos de JavaScript. El porqué de cada decisión está en [docs/diseno.md](docs/diseno.md).

```sh
npm test            # lógica (Node 22 o posterior)
npm run e2e         # la app entera en Chromium; necesita Playwright
npm run servir      # http://localhost:8080
npm run preparar    # obligatorio antes de publicar un cambio: actualiza la versión sin conexión
```

Para añadir un botón de serie: deja el MP3 en `sonidos/` y su línea en `catalogo.json`.

## Créditos

Cada botón guarda el autor, la licencia y el enlace de su sonido; la lista completa está en *Ajustes → Créditos y licencias*.

- **Sonidos CC0:** autores de [Freesound](https://freesound.org) (muchos localizados gracias al conjunto [ESC-50](https://github.com/karolpiczak/ESC-50) de K. J. Piczak), [Wyzowl sfx-kit](https://github.com/wyzowl/sfx-kit), [rubberduck](https://opengameart.org/users/rubberduck), [Ben Burnes](https://abstractionmusic.com/), [Versilian Studios](https://github.com/sgossner/VSCO-2-CE), [VCSL](https://github.com/sgossner/VCSL) e il112.
- **Sonidos CC BY 4.0:** "Oculus Audio Pack 01" by Oculus VR, LLC (https://developers.meta.com/vr/downloads/package/oculus-audio-pack-1/), licensed under CC BY 4.0. Files renamed to the UCS naming convention; OGG previews transcoded from the original WAVs. En esta app se han recortado, mezclado e igualado de volumen.
- **Dibujos:** [Fluent Emoji High Contrast](https://github.com/microsoft/fluentui-emoji), © Microsoft, [licencia MIT](iconos/LICENSE-fluentui-emoji.txt).
- **Arrastrar y ordenar:** [SortableJS](https://github.com/SortableJS/Sortable), [licencia MIT](vendor/sortable-LICENSE.txt).
- **Letra:** [Sofia Sans](https://github.com/lettersoup/Sofia-Sans), [licencia OFL 1.1](fuentes/OFL.txt).
