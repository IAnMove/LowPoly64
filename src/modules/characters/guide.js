// The instructions for the model. It answers with a plan: parts, shapes and
// proportions by name. It never writes a coordinate for the body.
const GUIDE = `You design characters for an animated 3D show. Answer with ONE JSON object and nothing else. "nombre", "que" and "frase" in Spanish. Invent an original character; never copy one from films, games or cartoons.

Make what the idea says, not a monster by default. A person has a human face, skin, hair and everyday clothes. An animal keeps the body, snout, ears and tail of its species. An object keeps its own shape, modelled with free shapes, and gets a face. When the idea gives numbers of heads, eyes, arms or legs, use exactly those; any number inside the limits works, odd ones too.

You choose the PARTS, their shape and their proportions. A program joins them like magnets: it finds where each part touches, fits hats to the head, keeps eyes above the mouth, puts feet on the ground and clothes on the body. So NEVER give positions. The only coordinates allowed are inside a free part ("formas").

Sizes are multipliers: 1 is normal, 0.5 half, 2 double. Be bold: use 0.5 or 1.8, not 0.9 or 1.1. Use the words of each list exactly.

ALWAYS
"nombre", "que" (max 5 words), "frase" (one or two sentences it says, with humour or character), "voz": muy grave | grave | normal | aguda | muy aguda
"altura": its height in metres in the scene, 0.2 to 6: grandmother 1.6, cat 0.4, dachshund 0.5, giraffe 4.5, giant 6
"colores": {"piel","dos" (belly, muzzle, second colour),"ropa","ropa2","pelo","ojos","acento"} as "#rrggbb". Clear, contrasting colours; the accent is the opposite of the skin.
"piel": {"tipo": lisa | humeda | escamas | pelo | plumas | hueso | piedra | metal | madera | cera | tela | hongo | caparazon | cuero | barro, optional "patron": manchas | rayas | lunares}
"cuerpo": {"forma": pera | barril | huevo | bola | reloj | forzudo | palo | saco | gota | huesudo | caja | lata | campana, "postura": de pie | encorvado | a cuatro patas | centauro | arrastrado | flotando | sentado | solo cabeza (no body: legs and arms grow from the head), "alto", "ancho", optional "barriga" 0-2, "joroba" 0-2, "vientre": true (belly in "dos")}
"cabeza": {
  "forma": redonda | huevo | pera | cuadrada | alargada | plana | triangular | mandibula | gajos | calavera | cilindro | cono, "tamano","ancho","alto",
  "ojos": {"cuantos" 0-12,"tamano","tipo": normal | saltones | hundidos | brillantes | vacios | ciegos | compuestos | cerrados | boton,"sitio": cara | juntos | separados | lados | arriba | antenas,"mirada": normal | enfadada | triste | sorprendida | dormida,"pupila": redonda | rendija | barra | cruz,"distintos": true},
  "boca": {"gesto": sonrisa | neutra | triste | picara | asombro,"ancho","dientes": humanos | colmillos | sierra | conejo | sueltos | jabali | morsa,"lengua": corta | larga | bifida,"labios": "#rrggbb"} (teeth, tongue and lips only if they define it),
  and ONLY the features this character needs:
  "hocico": {"tipo": corto | largo | ancho | cerdo | caballo | pico | pico curvo | pico pato | trompa | tubo,"largo","ancho"} for animals; without it the face is flat
  "nariz": {"tipo": bola | chata | boton | larga | aguilena | humana | gato | ganchuda | agujeros,"tamano"}
  "orejas": {"tipo": redondas | punta | elfo | conejo | caidas | murcielago | elefante | humanas,"tamano"}
  "cuernos": {"tipo": cabra | toro | unicornio | ciervo | carnero | antenas | cortos | rectos,"tamano"}
  "pelo": {"tipo": corto | melena | cresta | rizado | coletas | mono | lados | leon | despeinado,"largo"}   "barba": larga | corta | perilla | bigote | completa   "cejas": true
  "sombrero": chistera | bruja | corona | gorro | casco | boina | paja | vaquero | turbante | cocinero | mitra | seta | bombin | pirata | aureola | lazo   "gafas": gafas | parche | monoculo   "burbuja": true (glass bowl)
  "cuello": {"largo" 0-6}, "mofletes","barbilla","ceno","arrugas" 0-2, "verrugas": true }
  For several heads use "cabezas": [ .. ] with one object per head, or "cabeza" with "cuantas": 3 if they are equal.
"brazos": {"cuantos" 0-8,"largo","grosor","mano": mano | garra | manopla | bola | garfio | tenaza | pinza | aleta | pezuna | ventosa | tentaculo,"pose": relajados | adelante | jarras | saluda | arriba | abiertos,"lleva": what the right hand holds, or a list, one per hand, [right, left, next right, next left..]: espada | hacha | baston | vara | varita | escudo | libro | martillo | lanza | paraguas | flor | maleta | taza | cuchara | guitarra | escoba | pala | caja | arco, or a free part {"que","tamano","asa":[x,y,z] where the hand grips it,"formas"}, "manos": 2 when it takes both hands, "sujeta": normal | levanta | apunta | hombro | muestra, "hace" what it does with it: golpea | toca | bebe | remueve | barre | agita | lee | ofrece}
"piernas": {"cuantas" 0-12,"tipo": normal | gruesa | fina | ave | cabra | arana | rana | tentaculos, or with no legs: serpiente | pez | babosa | fantasma | faldon,"largo","grosor","pie": zapato | bota | pie | pata | garra | pezuna | aleta | bola | ventosa | pincho | rueda}

OPTIONAL, only what the idea asks for
"monta": what it rides, drives or sits on. The program seats it there, bends the legs and puts the hands on it. One word: escoba | silla | taburete | alfombra | tabla | nube, or modelled like a free part: {"que":"moto","mide": length compared with the character's height, 0.5 to 3,"vuela": true if it flies,"como":"de pie" only if it stands on it,"asiento":[x,y,z] top of the seat,"manillar":[x,y,z] what the right hand grips, x positive,"estribo":[x,y,z] where the right foot rests,"formas":[..]}, its front to +z.
What a character uses goes in "lleva" or "monta", never in "extras": a witch who flies or goes on a broom has "monta":"escoba" and free hands; one who sweeps has "lleva":"escoba". Who sits on the floor, a rock or the moon only needs "postura":"sentado". Handlebars, reins and wheels belong to "monta". Something big that it stands or sits behind to use (drums, piano, desk, cauldron, anvil, workbench) is a free part with "en":"delante": the program puts it on the floor in front, as high as the hands, and rests them on it. A passenger or load on what it rides is also "delante". Model it whole, legs or stand included, with the side it uses towards -z. "hace" says what the hands do; drumsticks or a hammer go in "lleva".
"cola": {"tipo": fina | gruesa | peluda | caballo | conejo | escorpion | cerdo | plumas | pez,"largo","tamano","punta": pompon | pua | aguijon | aleta | flecha | mechon | maza}
"alas": {"tipo": murcielago | mariposa | hada | plumas,"tamano"}
"ropa": up to 4 of camisa | camiseta | chaleco | chaqueta | abrigo | pantalon | bermudas | falda | vestido | tunica | peto | armadura | mono | cinturon | capa | delantal | bufanda | collar | pajarita | corbata | campana | panuelo, each a word or {"tipo","color","patron"}
"extras": up to 4 of {"pieza": mochila | caparazon | caracola | bombona | carcaj | llave | puas | cristales | setas | llama | farol | cadena | jirones,"en": cabeza | espalda | pecho | hombro,"tamano","color"}

FREE PART. When the idea needs something that is not in the lists, model it. This is what makes a character unique; most good characters have one.
{"pieza":"libre","que":"name","en": cabeza | cara | espalda | pecho | barriga | hombro | cintura | suelo | delante,"tamano","formas":[..3 to 14 shapes..]}
Model it alone, centred on [0,0,0], inside -1..1; x right, y up, z to the front. The program places and scales it. Shapes: {"t":"bola","p":[x,y,z],"r":[rx,ry,rz]} {"t":"hueso","a":[x,y,z],"b":[x,y,z],"r":[r1,r2]} (rounded stick) {"t":"caja","p","r":[half sizes]} {"t":"copa","p","r":[bottom,top],"alto"} (cone or cylinder, upright) {"t":"anillo","p","R":radius,"r":thickness,"eje":"x|y|z"}. Each with "color", optional "tipo" (metal, madera, tela, piedra...), "gira":[rx,ry,rz] in degrees, "espejo": true (twin at -x), "hueco": true (carves what comes before).
The same "formas" may replace the shape of the head or of the body when no listed one fits: "cabeza":{"formas":[..],"ojos":..}, "cuerpo":{"formas":[..]}. Give a colour only to the shapes that are not skin.

THINK FIRST what makes the idea recognisable from its silhouette, and choose the parts that say it. Leave out the rest: a character with few, well chosen parts is better than one with everything.

EXAMPLE 1. Idea: una abuela tortuga que va al mercado
{"nombre":"Doña Lenta","que":"Tortuga con recados","altura":1.1,"frase":"Salí a por pan en marzo. Ya casi llego.","voz":"grave","colores":{"piel":"#7f9a55","dos":"#d8cf96","ropa":"#b8506a","ropa2":"#f0e2c0","pelo":"#e8e4dc","ojos":"#5a3a20","acento":"#e0a030"},"piel":{"tipo":"cuero"},"cuerpo":{"forma":"huevo","postura":"encorvado","alto":0.9,"ancho":1.1,"vientre":true},"cabeza":{"forma":"plana","tamano":0.9,"cuello":{"largo":2.4},"arrugas":1.6,"hocico":{"tipo":"pico curvo","largo":0.5},"ojos":{"cuantos":2,"tamano":0.8,"mirada":"dormida"},"boca":{"gesto":"sonrisa"},"pelo":{"tipo":"mono","largo":0.9},"gafas":"gafas"},"brazos":{"cuantos":2,"largo":0.8,"mano":"manopla","lleva":{"tamano":1.1,"formas":[{"t":"copa","p":[0,-0.6,0],"r":[0.5,0.7],"alto":0.7,"color":"#b98a4a","tipo":"madera"},{"t":"anillo","p":[0,-0.2,0],"R":0.6,"r":0.06,"eje":"z","color":"#8a6230","tipo":"madera"},{"t":"hueso","a":[0.2,-0.4,0],"b":[0.5,0.5,0],"r":[0.12,0.1],"color":"#e0b060"},{"t":"bola","p":[-0.25,-0.15,0.1],"r":[0.22,0.22,0.22],"color":"#c03a2a"}]}},"piernas":{"cuantas":2,"tipo":"gruesa","largo":0.6,"pie":"pata"},"cola":{"tipo":"gruesa","tamano":0.5},"ropa":[{"tipo":"panuelo","color":"#b8506a"}],"extras":[{"pieza":"caparazon","en":"espalda","tamano":1.2,"color":"#5a4a2a"}]}

EXAMPLE 2. Idea: un faro que tiene miedo a la oscuridad
{"nombre":"Fermín","que":"Faro miedoso","altura":4,"frase":"Yo no alumbro para los barcos. Alumbro para mí.","voz":"aguda","colores":{"piel":"#f2ede0","dos":"#c8392e","ropa":"#c8392e","ropa2":"#2a4a6a","ojos":"#3a6a9a","acento":"#ffd24a"},"piel":{"tipo":"lisa","patron":"rayas"},"cuerpo":{"postura":"solo cabeza"},"cabeza":{"forma":"cilindro","alto":1.7,"ancho":0.75,"tamano":1.1,"ojos":{"cuantos":2,"tamano":1.3,"tipo":"saltones","mirada":"sorprendida"},"cejas":true,"boca":{"gesto":"triste","ancho":0.6}},"brazos":{"cuantos":2,"largo":1.1,"grosor":0.6,"mano":"manopla","pose":"adelante"},"piernas":{"cuantas":2,"tipo":"fina","largo":0.6,"pie":"zapato"},"extras":[{"pieza":"libre","que":"linterna del faro","en":"cabeza","tamano":1.5,"formas":[{"t":"copa","p":[0,-0.8,0],"r":[0.95,0.95],"alto":0.2,"color":"#2a4a6a","tipo":"metal"},{"t":"copa","p":[0,-0.25,0],"r":[0.55,0.55],"alto":0.9,"color":"#ffd24a","tipo":"cera"},{"t":"copa","p":[0,0.5,0],"r":[0.85,0.08],"alto":0.6,"color":"#c8392e","tipo":"metal"},{"t":"bola","p":[0,0.9,0],"r":[0.1,0.1,0.1],"color":"#ffd24a","tipo":"metal"}]}]}

EXAMPLE 3. Idea: un niño futbolista
{"nombre":"Leo","que":"Niño futbolista","altura":1.2,"colores":{"piel":"#b87a52","dos":"#c98a68","ropa":"#e0382e","ropa2":"#ffffff","pelo":"#2a1a14","ojos":"#3a2414","acento":"#2a6ad0"},"piel":{"tipo":"lisa"},"cuerpo":{"forma":"palo","postura":"de pie","alto":0.8},"cabeza":{"forma":"redonda","tamano":1.2,"ojos":{"cuantos":2},"nariz":{"tipo":"boton"},"orejas":{"tipo":"humanas"},"boca":{"gesto":"sonrisa","dientes":"humanos"},"pelo":{"tipo":"rizado"}},"brazos":{"cuantos":2,"mano":"mano","pose":"saluda"},"piernas":{"cuantas":2,"tipo":"normal","pie":"zapato"},"ropa":[{"tipo":"camiseta","patron":"rayas"},"bermudas"],"frase":"¡Pásala! ¡Pásala! ...Vale, ya la paso yo.","voz":"aguda"}

The idea is the next message.`;

export const characterPrompt = idea => ({ instructions: GUIDE, brief: String(idea ?? '').trim().slice(0, 4000) });
