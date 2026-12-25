// Traduce búsquedas de sonidos del español al inglés, sin conexión.
// Los bancos de sonidos están etiquetados en inglés: «trueno» no encuentra casi nada, «thunder» sí.

const DICTIONARY = `
# Público y personas
aplauso|aplaudir|aplaudiendo|aplaude|palmada|palma=applause
ovacion|ovacionar=cheer applause
abucheo|abuchear|abucheando=boo crowd
publico|multitud|muchedumbre|aficion|grada=crowd
gente|persona=people
animar|animando|vitorear|vitores|vitor|hurra=cheer
risa|reir|riendo|riendose|rie|rien|carcajada|risita=laugh
risa enlatada|risas enlatadas=laugh track
risa malvada|risa de bruja|risa malefica=evil laugh
grito|gritar|gritando|grita|chillido|chillar|chillando=scream
llanto|llorar|llorando|llora|lloro=cry
susurro|susurrar|susurrando=whisper
silencio|silenciar|shh|chist=shush
voz|voces=voice
hablar|hablando|habla|charla|conversacion=talking
bebe=baby
nino|nina|crio|chiquillo=children
hombre|senor=man
mujer|senora=woman
abuelo|abuela=old person
asombro|sorpresa=gasp
suspiro|suspirar=sigh
decepcion|decepcionado=aww disappointed
pena|lastima|compasion=aww
ternura|tierno|mono de ternura=aww
canto|cantar|cantando|canta=singing
coro=choir
tararear|tarareo=humming
silbido|silbar|silbando=whistle

# Cuerpo
paso|pisada|andar|andando|caminar|caminando=footsteps
correr|corriendo|carrera=running
ronquido|roncar|roncando|ronca=snore
estornudo|estornudar|estornudando=sneeze
tos|toser|tosiendo=cough
hipo=hiccup
beso|besar=kiss
bostezo|bostezar|bostezando=yawn
pedo|pedorreta|ventosidad|flatulencia=fart
eructo|eructar|eructando=burp
respiracion|respirar|respirando=breathing
latido|corazon|latidos del corazon|latido del corazon=heartbeat
masticar|masticando|comer|comiendo=eating
beber|bebiendo|sorber|sorbo=drinking
tragar|trago=gulp
mordisco|morder|mordiendo|crujiente=crunch
chasquido|chasquear|chasquear los dedos|chasquido de dedos=finger snap
bofetada|bofeton|torta|cachete=slap
punetazo|golpear|golpeando=punch
diente|cepillar|cepillo de dientes|cepillarse los dientes=brushing teeth
sonarse|moco=nose blow
vomito|vomitar=vomit

# Concurso y espectáculo
acierto|correcto|correcta|bien|respuesta correcta|acertar=correct
error|fallo|incorrecto|incorrecta|mal|equivocado|respuesta incorrecta|fallar=wrong buzzer
pulsador|zumbador=buzzer
tachan|tada|ta da=tada
redoble|redoble de tambor|redoble de tambores=drum roll
badumtss|ba dum tss|chiste|remate=rimshot
fanfarria=fanfare
cuenta atras=countdown
suspense|suspenso|intriga|tension=suspense
premio|bote|recompensa=prize win
ganar|ganador|ganadora|victoria|exito|triunfo=win
perder|perdedor|derrota|fracaso=lose fail
concurso=game show
trombon triste|trompeta triste=sad trombone
tragaperras|casino|ruleta=slot machine
ruleta girando=wheel spin
tictac|tic tac=ticking clock
gong=gong
campanilla|cascabel=small bell
confeti|matasuegras=party popper
presentacion|entrada triunfal=intro
transicion=transition
exitoso|logro=success

# Humor y dibujos animados
boing|muelle|rebote|rebotar|rebotando|bote de pelota=boing spring
gracioso|graciosa|divertido|divertida|comico|comica|humor=funny
dibujo animado|dibujos animados|caricatura=cartoon
resbalon|resbalar|resbalando=slip
silbato de embolo|flauta de embolo=slide whistle
bocina de payaso|nariz de payaso=clown horn
payaso|circo=circus
disco rayado|rayar disco|scratch=record scratch
rebobinar|rebobinado=rewind
pop|taponazo=pop
globo=balloon
globo desinflandose=balloon deflate

# Animales
animal=animal
perro|perra|perrito|cachorro=dog
ladrido|ladrar|ladrando|ladra=dog bark
gato|gata|gatito=cat
maullido|maullar|maullando|miau=cat meow
ronroneo|ronronear|ronroneando=cat purr
gallo|quiquiriqui=rooster
gallina=chicken
pollito|pollo=chick
vaca|toro|ternero|mugido|mugir|mugiendo=cow
cerdo|cerda|cerdito|gorrino=pig
oveja|cordero|balido|balar|balando=sheep
cabra|cabrito=goat
caballo|yegua|potro=horse
relincho|relinchar|relinchando=horse neigh
galope|galopar|galopando|trote=horse gallop
burro|asno|rebuzno=donkey
leon|leona=lion
rugido|rugir|rugiendo|ruge=roar
tigre=tiger
oso|osito=bear growl
elefante=elephant
mono|chimpance|gorila|macaco=monkey
lobo|loba|aullido|aullar|aullando=wolf howl
zorro=fox
raton|rata=mouse squeak
ardilla=squirrel
conejo=rabbit
ciervo=deer
foca|leon marino=seal
ballena=whale
delfin=dolphin
pez|peces|pescado=fish
tiburon=shark
rana|sapo|croar|croando=frog
serpiente|culebra|cascabel de serpiente=snake
cocodrilo=crocodile
tortuga=turtle
dinosaurio|tiranosaurio=dinosaur
pajaro|ave|pajarito=bird
trino|piar|piando|gorjeo=bird chirp
paloma=pigeon
buho|lechuza|ulular=owl
cuervo|graznido=crow
aguila|halcon=eagle
gaviota=seagull
loro|papagayo|periquito=parrot
canario=canary
pato|pata|cuac=duck quack
ganso|oca=goose
pavo=turkey bird
pinguino=penguin
cuco=cuckoo
abeja|avispa|enjambre=bee
mosca|zumbido|moscardon=fly buzz
mosquito=mosquito
grillo=cricket
cigarra|chicharra=cicada
insecto|bicho=insect
hormiga=ant
granja=farm animals
selva|jungla=jungle
zoo|zoologico=zoo

# Naturaleza y tiempo
naturaleza=nature
lluvia|llover|lloviendo|llueve=rain
tormenta|tempestad=thunderstorm
trueno|tronar|relampago=thunder
rayo=lightning
viento|ventoso|brisa=wind
vendaval|huracan|tornado=strong wind
granizo=hail
nieve|nevar|nevada=snow
hielo|congelado|congelar=ice
mar|oceano=sea
ola|oleaje=waves
playa=beach
rio|arroyo|riachuelo=river
cascada|catarata=waterfall
agua=water
gota|goteo|gotear|goteando=water drop
burbuja|burbujear|burbujeo=bubbles
chapoteo|salpicadura|salpicar|chapuzon=splash
fuego|hoguera|llama|fogata=fire
crepitar|chisporroteo=fire crackling
bosque=forest
hoja|hojarasca=leaves
rama|palo=branch
arbol=tree
volcan=volcano
terremoto|temblor=earthquake
roca|piedra|avalancha=rocks
cueva|caverna=cave
noche|nocturno=night
amanecer|manana=morning
campo=countryside
primavera=spring birds
subacuatico|submarino|bajo el agua=underwater

# Casa
casa|hogar=home
puerta|porton=door
chirrido|chirriar|chirriante|chirriando|chirria|rechinar=creak
portazo=door slam
abrir|abriendo|abre=open
cerrar|cerrando|cierra=close
llamar a la puerta|llaman a la puerta|golpes en la puerta|toc toc|tocar la puerta=door knock
timbre|telefonillo|timbre de puerta|timbre de la puerta=doorbell
llave|cerradura|cerrojo=key lock
ventana=window
cristal|vidrio=glass
cristal roto|cristales rotos|romper cristal|vidrio roto=glass break
romper|roto|rota|rompiendo|rompe|rotura=break
plato|vajilla=dishes
vaso|copa|brindis|brindar=glass clink
botella=bottle
descorchar|corcho|champan=cork pop
lata=can open
olla|sarten|cacerola=pan
cocina|cocinar|cocinando=kitchen
freir|friendo|fritura=frying
hervir|hirviendo=boiling
microondas=microwave
cuchillo|cortar|cortando=knife
tenedor|cuchara|cubierto=cutlery
grifo=faucet water
ducha=shower
bano|banera=bath
cisterna|vater|inodoro|retrete|tirar de la cadena=toilet flush
aspiradora|aspirador=vacuum cleaner
lavadora=washing machine
secador=hair dryer
ventilador=fan
escoba|barrer|barriendo=sweeping
reloj=clock
despertador|alarma=alarm clock
alerta|emergencia=alert
interruptor|luz=light switch
mueble|silla|arrastrar|arrastrando=chair drag
cama=bed
telefono=phone ring
movil|vibracion|vibrar=phone vibrate
mensaje|notificacion|aviso|whatsapp=notification
television|tele=tv
radio=radio
interferencia|estatica=static noise
caja=box
bolsa|plastico=plastic bag
cremallera=zipper
papel=paper
arrugar|arrugando=paper crumple
rasgar|rasgando=tear paper
cinta adhesiva|celo=tape
cerilla|encender|mechero=match light
vela|soplar|soplando|soplo=blow

# Cole y oficina
colegio|escuela|cole|instituto|clase|aula=school
timbre del colegio|timbre de colegio|campana del colegio|sirena del colegio|timbre del cole=school bell
recreo|patio|parque infantil=playground
lapiz|escribir|escribiendo|boligrafo=writing pencil
tiza|pizarra=chalk
libro|pagina|pasar pagina=page turn
tijera=scissors
grapadora=stapler
teclado|teclear|tecleando=keyboard typing
maquina de escribir=typewriter
raton de ordenador|clic|click=mouse click
ordenador|computadora=computer
impresora=printer
oficina=office
camara|foto|fotografia|camara de fotos=camera shutter
caja registradora=cash register
dinero|billete=money
moneda=coin

# Transporte y ciudad
coche|auto|automovil=car
arrancar|arrancando|arranque=start engine
motor=engine
moto|motocicleta=motorcycle
camion=truck
autobus|bus=bus
bicicleta|bici=bicycle
timbre de bicicleta=bicycle bell
tren|locomotora=train
tren de vapor=steam train
metro=subway
tranvia=tram
avion=airplane
helicoptero=helicopter
barco|buque=ship horn
lancha=boat
sirena=siren
ambulancia=ambulance siren
policia=police siren
bombero=fire truck siren
claxon|pitar|pitido de coche|bocina de coche=car horn
bocina|bocinazo|trompeta de aire|bocina de aire=air horn
frenazo|frenar|frenada|frenando|derrape|derrapar=tire screech
choque|accidente|chocar|chocando=car crash
trafico|atasco=traffic
ciudad|calle=city
ascensor=elevator
escalera=stairs
semaforo=traffic light
obra|construccion=construction
taladro|taladrar=drill
martillo|martillazo=hammer
sierra|serrar=saw
motosierra=chainsaw
excavadora=excavator
tractor=tractor
iglesia|campanario=church
campana|campanada=bell
campana de iglesia|campanas de iglesia=church bell
restaurante|bar|cafeteria=restaurant ambience
supermercado|tienda|mercado=shop
estacion=station
aeropuerto=airport

# Deporte y juegos
gol=goal crowd
estadio=stadium crowd
futbol=soccer
baloncesto|canasta=basketball
tenis=tennis
silbato|pitido|arbitro=whistle referee
pelota|balon=ball
campana de boxeo|boxeo|ring=boxing bell
bolos=bowling
billar=billiard
dado=dice
carta|baraja|naipe=cards shuffle
ficha|domino=tile
canica=marble
comba|saltar|salto|saltando=jump
piscina=pool splash
deporte=sport
videojuego|arcade|retro|ocho bits|8 bits=8 bit game
subir de nivel|nivel=level up
fin de la partida|fin del juego|partida terminada=game over
vida extra|potenciador=power up
juguete=toy
caja de musica=music box
patito de goma|juguete chillon=squeaky toy
fiesta=party
cumpleanos=birthday
navidad|navideno|papa noel=christmas
trineo|cascabeles=sleigh bells
halloween=halloween
fuego artificial|fuegos artificiales|petardo|pirotecnia=fireworks
artificial=artificial

# Música e instrumentos
musica=music
cancion|melodia=melody
instrumento=instrument
tambor=drum
bateria=drum kit
bombo=bass drum
caja de bateria=snare
platillo=cymbal
pandereta=tambourine
maraca=maracas
triangulo=triangle bell
xilofono|marimba=xylophone
piano=piano
organo=organ
guitarra=guitar
guitarra electrica=electric guitar
bajo=bass
violin=violin
violonchelo=cello
arpa=harp
trompeta|corneta=trumpet
trombon=trombone
tuba=tuba
saxofon|saxo=saxophone
flauta=flute
clarinete=clarinet
gaita=bagpipes
acordeon=accordion
armonica=harmonica
ukelele=ukulele
orquesta=orchestra
sintetizador=synth
ritmo|base=beat loop
bucle=loop
nota=note
acorde=chord
afinar=tuning
jazz=jazz
flamenco=flamenco
castanuela=castanets

# Fantasía, miedo y ciencia ficción
magia|magico|magica|varita|varita magica=magic
hechizo|conjuro|encantamiento=magic spell
hada|purpurina|brillo|brillante|destello=sparkle
pocion=potion bubbles
bruja|hechicera=witch
fantasma|espiritu|espectro=ghost
monstruo|criatura|bestia=monster
zombi|zombie=zombie
vampiro=vampire
esqueleto|hueso=bones
dragon=dragon
ogro|gigante|troll=giant
duende|elfo|gnomo=goblin
princesa|castillo=castle
pirata=pirate
miedo|terror|terrorifico|horror=horror
misterio|misterioso|misteriosa=mystery
encantado|encantada|casa encantada=haunted
oscuro|siniestro|tenebroso=dark
cadena=chains
espacio|espacial|galaxia=space
nave espacial|nave=spaceship
ovni|platillo volante|extraterrestre|alienigena|marciano=alien ufo
robot|androide=robot
laser=laser
teletransporte|portal=teleport
cohete|despegue|despegar|despegando=rocket launch
futurista=futuristic
electrico|electricidad|chispazo|chispa=electric spark
electronico|electronica=electronic
energia=energy
maquina|maquinaria=machine
engranaje=gears

# Acción
explosion|explotar|explotando|estallar|estallido=explosion
bomba=bomb
disparo|disparar|disparando|tiro=gunshot
pistola=gun
ametralladora=machine gun
canon=cannon
espada|sable=sword
espada laser=lightsaber
flecha|arco=arrow
escudo|armadura=armor
latigo=whip
golpe|impacto|golpetazo|porrazo=hit impact
caida|caer|cayendo|cae=fall
lanzar|lanzamiento=throw
zas|fiu|silbido de aire|rafaga=whoosh
rapido|veloz|velocidad=fast
volar|volando|vuelo=flying
aleteo|ala|aletear=wings flap
crujido|crujir=crack
derrumbe|derrumbarse=collapse
guerra|batalla|lucha|pelea=battle
helice=propeller

# Cualidades
fuerte|alto=loud
suave|flojo=soft
largo|larga=long
corto|corta|breve=short
lento|lenta=slow
grave|profundo|profunda=deep
agudo|aguda=high pitched
grande|enorme|gigantesco=big
pequeno|pequena|chico=small
viejo|vieja|antiguo|antigua=old
nuevo|nueva=new
triste|melancolico=sad
alegre|feliz|contento=happy
epico|epica|heroico=epic
dramatico|dramatica=dramatic
raro|rara|extrano|extrana=weird
lejano|lejos|distante=distant
metal|metalico|metalica=metal
madera=wood
goma=rubber
tela|ropa=cloth
eco|reverberacion=echo
real|realista=real
ambiente|ambiental=ambience
relajante|relajacion|calma|tranquilo=relaxing
ruido=noise
ruido blanco=white noise
sonido=sound
efecto=effect
dedo=finger
mano=hand
pie=foot
`;

// Palabras que no ayudan a buscar.
const EMPTY = new Set('a al ante con de del desde el ella ellas ellos en entre es esa ese eso esta este esto hacia la las le les lo los mas me mi mientras muy o para pero por que se ser si sin sobre son su sus te tu un una uno unas unos y ya como cuando donde está estan haciendo hace suena sonando algo quiero busco tipo sonido efecto the of and in on with to from'.split(' '));

export function normalize(text) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

const phrases = new Map();
const englishWords = new Set();
let longest = 1;
for (const line of DICTIONARY.split('\n')) {
  const [spanish, english] = line.split('=');
  if (!english) continue;
  for (const key of spanish.split('|')) {
    phrases.set(normalize(key), english);
    longest = Math.max(longest, key.split(' ').length);
  }
  for (const word of english.split(' ')) englishWords.add(word);
}

// Formas que puede tener una palabra en el diccionario: tal cual, singular, masculino.
function forms(word) {
  const list = [word];
  if (word.endsWith('es')) list.push(word.slice(0, -2));
  if (word.endsWith('s')) list.push(word.slice(0, -1));
  for (const w of [...list]) if (w.endsWith('a')) list.push(`${w.slice(0, -1)}o`);
  return list;
}

function lookup(tokens) {
  if (tokens.length > 1) return phrases.get(tokens.join(' ')) ?? phrases.get(tokens.map((t) => forms(t).find((f) => phrases.has(f)) ?? t).join(' '));
  for (const f of forms(tokens[0])) if (phrases.has(f)) return phrases.get(f);
  return undefined;
}

/** «una puerta que chirría» → { text: 'door creak', unknown: [] } */
export function toEnglish(text) {
  const tokens = normalize(text).split(' ').filter(Boolean);
  const words = [], unknown = [];
  const add = (english) => { for (const w of english.split(' ')) if (!words.includes(w)) words.push(w); };
  for (let i = 0; i < tokens.length;) {
    let taken = 0;
    for (let n = Math.min(longest, tokens.length - i); n > 1 && !taken; n--) {
      const found = lookup(tokens.slice(i, i + n));
      if (found) { add(found); taken = n; }
    }
    if (!taken) {
      const token = tokens[i];
      if (!EMPTY.has(token)) {
        const found = lookup([token]);
        if (found) add(found);
        else { add(token); if (!englishWords.has(token) && !/^\d+$/.test(token)) unknown.push(token); }
      }
      taken = 1;
    }
    i += taken;
  }
  if (!words.length) for (const token of tokens) { const found = lookup([token]); if (found) add(found); }
  return { text: words.join(' '), unknown };
}
