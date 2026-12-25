import { toEnglish } from './translate.js';

// icono | nombre | palabras en inglés que lo eligen. Con «~» detrás, solo si no hay nada más concreto.
const TABLE = `
clapping-hands|Aplauso|applause,clapping,clap,claps,ovation
party-popper|Fiesta|tada,party,celebration,confetti,party popper,cheer,hooray
drum|Tambor|drum,drums,drum roll,rimshot,snare,percussion,cymbal,kick,badum
long-drum|Tambor africano|bongo,djembe,conga,tribal
trumpet|Trompeta|trumpet,brass,sad trombone,trombone
postal-horn|Corneta|fanfare,bugle,horn~,french horn
saxophone|Saxofón|saxophone,sax,jazz,tuba,clarinet
violin|Violín|violin,cello,strings,orchestra,harp
guitar|Guitarra|guitar,bass guitar,ukulele,rock music,flamenco,twang
banjo|Banjo|banjo,country music,bluegrass
accordion|Acordeón|accordion,harmonica,bagpipes
flute|Flauta|flute,slide whistle,recorder
maracas|Maracas|maracas,shaker,tambourine,castanets,xylophone,marimba
musical-keyboard|Piano|piano,organ,synth,chord
musical-notes|Música|music,melody,song,jingle,loop~,beat,music box,note~,tune
studio-microphone|Micrófono de estudio|singing,choir,podcast,recording~
microphone|Micrófono|microphone,karaoke,beatbox
headphone|Auriculares|headphones,dj
radio|Radio|radio,static noise,noise~,static
optical-disk|Disco|record scratch,vinyl,rewind,scratch
speaker-high-volume|Altavoz|sound~
megaphone|Megáfono|air horn,airhorn,megaphone,announcement
bell|Campana|bell,doorbell,small bell,sleigh bells,school bell,chime,notification,boxing bell,triangle
bellhop-bell|Timbre de mesa|ding,desk bell,service bell,buzzer
gong|Gong|gong
whistle|Silbato|whistle,referee
check-mark|Correcto|correct,success,right,yes,accept,win~
cross-mark|Error|wrong,error,fail,incorrect,no,denied,lose
red-question-mark|Pregunta|question,mystery,suspense,quiz,game show
hourglass-not-done|Reloj de arena|tension,waiting,thinking,slow~
stopwatch|Cronómetro|countdown,timer,stopwatch
alarm-clock|Despertador|alarm,alarm clock,alert~
mantelpiece-clock|Reloj|clock,ticking,tick
trophy|Trofeo|win,victory,prize,winner,champion,award,level up
star|Estrella|star
shooting-star|Estrella fugaz|shooting star,comet
sparkles|Brillo|sparkle,shimmer,glitter,twinkle,shine
video-game|Videojuego|video game,game,8 bit,game over
joystick|Arcade|arcade,retro,joystick,power up
game-die|Dado|dice,die,cards,shuffle,marble
slot-machine|Tragaperras|slot machine,casino,jackpot
puzzle-piece|Puzle|puzzle
coin|Moneda|coin,coins
money-bag|Dinero|money,cash register,cash,register
face-with-tears-of-joy|Risa|laugh,laughing,laughter,laughs,laugh track,funny,giggle,joke
clown-face|Payaso|clown,cartoon,silly,honk
face-with-open-mouth|Sorpresa|gasp,surprise,wow,ooh,yawn,sigh
face-screaming-in-fear|Grito|scream,horror,fear,shout,yell
loudly-crying-face|Llanto|cry,crying,sob
crying-face|Tristeza|sad,aww,disappointed
shushing-face|Silencio|shush,silence,quiet,whisper,shh
sleeping-face|Ronquido|snore,sleep,snoring,sleeping
sneezing-face|Estornudo|sneeze,cough,nose blow,hiccup,sick,vomit
kiss-mark|Beso|kiss
speaking-head|Voz|voice,talking,speech,burp,talk
busts-in-silhouette|Gente|people~,crowd~,boo,audience~
baby|Bebé|baby
person-running|Correr|running,run,escape
footprints|Pasos|footsteps,steps,walking,footstep
beating-heart|Corazón|heartbeat,heart,love
dashing-away|Aire|fart,whoosh,swoosh,swish,breathing,wings flap
wind-face|Viento|wind,windy,breeze,blow
dog-face|Perro|dog,bark,puppy
cat-face|Gato|cat,meow,purr,kitten
rooster|Gallo|rooster,cock crow,farm animals
chicken|Gallina|chicken,hen,cluck
baby-chick|Pollito|chick
cow-face|Vaca|cow,moo,cattle
pig-face|Cerdo|pig,oink
ewe|Oveja|sheep,lamb
goat|Cabra|goat
horse-face|Caballo|horse,gallop,neigh,horses
donkey|Burro|donkey
lion|León|lion,roar
tiger-face|Tigre|tiger
bear|Oso|bear,growl
elephant|Elefante|elephant
monkey-face|Mono|monkey,gorilla,chimp
wolf|Lobo|wolf,howl
fox|Zorro|fox
mouse-face|Ratón|mouse,rat,squeak
rabbit-face|Conejo|rabbit
frog|Rana|frog,croak,toad
snake|Serpiente|snake,hiss
crocodile|Cocodrilo|crocodile
turtle|Tortuga|turtle
t-rex|Dinosaurio|dinosaur
bird|Pájaro|bird,birds,chirp,canary,cuckoo
eagle|Águila|eagle,seagull,hawk,crow,raven
owl|Búho|owl
parrot|Loro|parrot
duck|Pato|duck,quack,goose
penguin|Pingüino|penguin
turkey|Pavo|turkey
honeybee|Abeja|bee,bees
cricket|Grillo|cricket,crickets,cicada
mosquito|Mosquito|mosquito
fly|Mosca|fly,buzz~
spider|Araña|spider,insect
butterfly|Mariposa|butterfly
fish|Pez|fish
shark|Tiburón|shark
spouting-whale|Ballena|whale,seal
dolphin|Delfín|dolphin
octopus|Pulpo|octopus,squid
unicorn|Unicornio|unicorn
cloud-with-rain|Lluvia|rain,hail,raining
cloud-with-lightning-and-rain|Tormenta|thunderstorm,storm
high-voltage|Rayo|thunder,lightning,electric,spark,zap,energy
water-wave|Olas|waves,wave,sea,ocean,beach,river,waterfall
droplet|Gota|drop,drip,water~,water drop
bubbles|Burbujas|bubbles,bubble,boiling,underwater
fire|Fuego|fire,flame,burning,campfire
snowflake|Nieve|snow,ice,cold,winter,freeze
tornado|Tornado|tornado,hurricane,strong wind
crescent-moon|Noche|night,moon,lullaby
volcano|Volcán|volcano,earthquake
mountain|Montaña|mountain,cave,echo
evergreen-tree|Bosque|forest,nature,countryside,woods
deciduous-tree|Árbol|tree,branch
palm-tree|Selva|jungle,island,zoo,tropical
rock|Piedra|rock,rocks,stone,avalanche
fallen-leaf|Hojas|leaves,autumn,spring birds
door|Puerta|door,creak,door knock,knock,door slam,open~,close~
key|Llave|key,lock,unlock
telephone|Teléfono|phone,phone ring,telephone,ringtone,ring~
mobile-phone|Móvil|vibrate,phone vibrate,mobile,cellphone
camera|Cámara|camera,shutter,photo
computer-mouse|Clic|click,mouse click
keyboard|Teclado|keyboard,typing,typewriter,computer
printer|Impresora|printer
envelope|Mensaje|message,email,mail
open-book|Libro|book,page,paper,paper crumple,tear paper,page turn
pencil|Lápiz|pencil,writing,chalk,drawing
scissors|Tijeras|scissors,cut,zipper,stapler,tape
toilet|Váter|toilet,flush
shower|Ducha|shower
bathtub|Baño|bath,faucet
broom|Escoba|sweeping,broom,witch,vacuum
light-bulb|Luz|light switch,idea,switch
electric-plug|Aparato|washing machine,machine~,hair dryer,fan,microwave,vacuum cleaner
fork-and-knife|Comida|eating,cutlery,kitchen,crunch,dishes,frying,pan,knife,food,restaurant
clinking-glasses|Brindis|glass clink,toast,cheers
bottle-with-popping-cork|Botella|cork pop,bottle,champagne,can open,pop~
wine-glass|Cristal roto|glass,glass break,break,shatter,drinking,gulp
television|Tele|tv,television
hammer|Martillo|hammer,construction,anvil
carpentry-saw|Sierra|saw,chainsaw,wood
wrench|Herramienta|drill,tool,repair,metal
gear|Mecanismo|gears,mechanical,mechanism,machinery,elevator
magnet|Imán|magnet
wrapped-gift|Regalo|gift,present,box
balloon|Globo|balloon
birthday-cake|Cumpleaños|birthday,cake
school|Cole|school,playground
church|Iglesia|church,church bell
automobile|Coche|car,car horn,engine,car crash,tire screech,traffic,motor
racing-car|Coche de carreras|race car,race,fast~
motorcycle|Moto|motorcycle,motorbike
bicycle|Bici|bicycle,bike
bus|Autobús|bus
delivery-truck|Camión|truck
tractor|Tractor|tractor,excavator,farm
locomotive|Tren|train,subway,tram,station,steam train
airplane|Avión|airplane,plane,airport,jet
helicopter|Helicóptero|helicopter,propeller
rocket|Cohete|rocket,rocket launch,launch
ship|Barco|ship,ship horn,boat horn
sailboat|Velero|boat,sail
police-car-light|Sirena|siren,emergency
police-car|Policía|police,police siren
ambulance|Ambulancia|ambulance
fire-engine|Bomberos|fire truck,firefighter
construction|Obras|under construction,road work
vertical-traffic-light|Semáforo|traffic light
cityscape|Ciudad|city,street,urban,office
stadium|Estadio|stadium,stadium crowd
soccer-ball|Gol|goal,soccer,football,ball,sport
basketball|Baloncesto|basketball,bounce
tennis|Tenis|tennis
boxing-glove|Golpe|punch,hit,slap,impact,boxing,kick impact,fight
ghost|Fantasma|ghost,haunted,spooky
skull|Calavera|skull,bones,skeleton,death,dead
person-zombie|Zombi|zombie,groan
person-mage|Mago|wizard,mage,evil laugh
person-fairy|Hada|fairy
dragon-face|Dragón|dragon,monster,creature,giant,beast
alien|Extraterrestre|alien
alien-monster|Marcianito|space invader,8 bit game
flying-saucer|Ovni|ufo,spaceship,space,alien ufo,sci fi
robot|Robot|robot,electronic~,futuristic
crystal-ball|Bola de cristal|crystal ball,vampire,fortune
magic-wand|Varita|magic,magic spell,spell,teleport,potion,magical
crossed-swords|Espadas|sword,swords,battle,duel,fight sword
dagger|Daga|dagger,lightsaber
shield|Escudo|shield,armor,knight
bow-and-arrow|Arco|arrow,bow
bomb|Bomba|bomb,cannon
collision|Explosión|explosion,explode,boom,crash,blast
firecracker|Petardo|firecracker
fireworks|Fuegos artificiales|fireworks
castle|Castillo|castle,medieval,princess
jack-o-lantern|Halloween|halloween,pumpkin
christmas-tree|Navidad|christmas
santa-claus|Papá Noel|santa,ho ho ho
snowman|Muñeco de nieve|snowman
pirate-flag|Pirata|pirate
water-pistol|Pistola|gun,gunshot,laser,shot,machine gun,shoot
satellite-antenna|Señal|satellite,signal,radar,sonar
circus-tent|Circo|circus
ferris-wheel|Feria|carnival,amusement park,fair
popcorn|Palomitas|popcorn,cinema
clapper-board|Claqueta|movie,film,action,transition,intro
teddy-bear|Juguete|toy,squeaky toy,teddy
spring|Muelle|boing,spring,boing spring,jump,bouncy
`;

export const DEFAULT_ICON = 'speaker-high-volume';

export const ICONS = TABLE.trim().split('\n').map((line) => {
  const [id, label, keywords] = line.split('|');
  return { id, label, keywords: keywords.split(',').map((k) => ({ words: k.replace('~', '').split(' '), generic: k.endsWith('~') })) };
});

const byId = new Map(ICONS.map((i) => [i.id, i]));
export const isIcon = (id) => byId.has(id);
export const iconLabel = (id) => byId.get(id)?.label ?? '';

/** Icono que mejor representa un nombre, en español o en inglés. */
export function suggestIcon(text) {
  const words = toEnglish(text ?? '').text.split(' ').flatMap((w) => (w.length > 3 && w.endsWith('s') ? [w, w.slice(0, -1)] : [w]));
  let best = DEFAULT_ICON, bestScore = 0;
  for (const icon of ICONS) for (const { words: wanted, generic } of icon.keywords) {
    const at = wanted.map((w) => words.indexOf(w));
    if (at.includes(-1)) continue;
    const score = wanted.length * 10 - (generic ? 9 : 0) - Math.min(...at) * 0.1;
    if (score > bestScore) { bestScore = score; best = icon.id; }
  }
  return best;
}
