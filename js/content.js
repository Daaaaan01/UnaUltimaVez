// =====================================================================
//  CONTENT.JS — Todo lo editable de la experiencia vive aquí.
//  No se usan fotos: los personajes se MODELAN en 3D con los rasgos de abajo.
//  Puedes agregar TODOS los párrafos que quieras en thoughts1 / thoughts2
//  (cada elemento del arreglo es un párrafo; se leen uno tras otro).
// =====================================================================
export const CONTENT = {

  // ---- Personajes (rasgos basados en tus fotos; colores en hex) -------
  characters: {
    dan: {
      skin: '#eab58c',
      hair: '#1a1824',          // negro, mediano, cortinas con raya al centro
      shirt: '#efe6cf',
      shirtAccent: '#d8212f',
      shirtText: ['THE', 'WEEKND'],
      pants: '#22252d',
      eye: '#6a4228',
      phone: '#2f5f8f',
    },
    mia: {
      skin: '#f7cdb0',
      hair: '#16141f',          // negro, largo, lacio, raya al centro
      top: '#1b2140',
      eye: '#7a4a30',
      freckles: true,
      septumRing: true,
    },
  },


  // ---- ORDEN DE LAS ESCENAS (después del zoom al ojo) ------------------
  // Puedes reordenar, quitar o repetir. Opciones: thoughts1, thoughts2, thoughts3, thoughts4, feed, pc, chat, bus, door, bed
  // (thoughts1 ya no se usa en el orden por defecto; agrégalo aquí si lo quieres de nuevo)
  flow: ['thoughts1','feed', 'thoughts2', 'pc', 'thoughts2_5','chat', 'thoughts3', 'bus', 'thoughts4', 'door', 'bed'],

  ambientWind: false,   // true = vuelve el "siseo" de viento procedural del ambiente (sonido en blanco); false = sin él

  // ---- MÚSICA DE FONDO (mp3 en bucle) -----------------------------------
  // Pon tus canciones en assets/music/. Clave = nombre de la escena del flow ('menu' = menú, 'zoom' = zoom al ojo).
  //  · una ruta  → suena esa canción (con fundido cruzado al cambiar)
  //  · {src, volume} → canción con volumen propio (0..1)
  //  · null      → silencio
  //  · (sin clave) → sigue sonando la anterior
  // Si un archivo no existe simplemente no suena (aviso en consola).
  music: {
    volume: 0.55,      
    background:'assets/music/background.mp3',                     // volumen base de la música
    menu: 'assets/music/menu.mp3',
    feed: 'assets/music/feed.mp3',
    pc: 'assets/music/pc.mp3',             // baja sola cuando habla Mía
    chat: 'assets/music/chat.mp3',
    bus: 'assets/music/bus.mp3',
    door: 'assets/music/door.mp3',
    bed: 'assets/music/bed.mp3',
  },

  // ---- TÍTULOS DE CAPÍTULO ----------------------------------------------
  // Clave = escena del flow. En las escenas de pensamientos (thoughts*) el título aparece sobre el espacio mental
  // justo antes del texto; en las demás aparece sobre negro antes de que entre la escena.
  chapterMs: 4200,                         // cuánto dura el título (un clic lo salta)
  chapters: {
    thoughts1: { num: 'Prólogo', title: 'Otra mañana' },
    thoughts2: { num: 'Capítulo I', title: 'Lo que tanto busqué' },
    thoughts3: { num: 'Capítulo II', title: 'El sí' },
    thoughts4: { num: 'Capítulo III', title: 'Ojos hermosos' },
    bed: { num: 'Epílogo', title: 'Llegar a casa' },
  },

  pc: {
    username: 'mia',                   // nombre que aparece en la burbuja de voz
    audio: 'assets/music/firstmsg.mp3',      // archivo de voz (pon tu mp3 en esa ruta)
    subtitle: '',                      // opcional: subtítulo con lo que dice el audio ('' = sin subtítulo)
    fallbackMs: 4500,                  // si el mp3 no se encuentra, la burbuja dura esto
  },

  // ---- Escena Autobús rumbo a Cuernavaca (POV nervioso) ----------------
  bus: {
    ticket: ['PUEBLA  →', 'CUERNAVACA'],
    sign: 'CUERNAVACA 28 km',
    arrival: 'BIENVENIDOS A CUERNAVACA',
    thoughts: [
      'Voy a volver a verla. Después de casi dos años, de verdad voy a verla.',
      'Qué extraño es todo esto. Hubo un momento en el que estaba convencido de que jamás volveríamos a hablar. Y ahora estoy aquí, sentado en un autobús, recorriendo kilómetros para encontrarme con ella.',
    '¿Seguirá siendo igual de bonita? Qué pregunta tan estúpida. Por supuesto que lo será. Aunque probablemente no tenga sentido seguir imaginando su cara cuando lo único que quiero es tenerla enfrente.',
    '¿Seguirá riéndose de las mismas tonterías?, ¿Conservará esa manera tan suya de hablar? ¿Tendrá aquellas expresiones que tanto me gustaban?. Quiero volver a conocerla, incluso las partes que seguramente han cambiado.',   
    'Casi dos años. ¿Cómo puede pasar tanto tiempo y aun así sentirse tan extraño estar a punto de verla? Es como si una parte de mí hubiera estado esperando este momento sin que yo terminara de darme cuenta.',    
    'No sé qué va a pasar cuando la tenga enfrente. No sé si las cosas serán cómodas, si habrá silencios o si terminaremos riéndonos como antes. Pero quiero vivirlo.',
    'Estoy nervioso. Estoy emocionado. Y, sobre todo, estoy feliz de que exista una oportunidad para volver a verla.',
    ],
  },

  // ---- Escena Puerta: frente a la callejuela, Mía abre -----------------
  door: { hintBell: 'Clic para tocar el timbre', hintNext: 'Clic para continuar' },

  // ---- Escena final: los dos en la cama + texto de cierre ----------------
  bed: {
    thoughts: [
      'Hay noches que uno quisiera guardar en una caja y abrirla cuando el mundo se pone gris.',
      'Esta es una de ellas: su respiración tranquila, el cuarto en oscuridad, y la certeza de que ya no estoy esperando afuera.',
      'Antes me preguntaba qué se sentía ser alguien a quien eligen. Ahora sé que se siente como llegar a casa.',
      'Y pensar que todo empezó con una foto, y siendo poco valiente.',
    ],
  },

  title: { main: 'Una última vez', sub: 'para ti, Mía' },

  credits: [
    { role: 'Historia y dirección', name: 'Dan' },
    { role: 'Programación', name: 'Dan otra vez' },
    { role: 'Arte 3D Software', name: 'Procedural & Three.js' },
    { role: 'Arte', name: 'Dan & Strawberrykoo' },
    { role: 'Música y sonido Software', name: 'Web Audio API' },
    { role: 'Música', name: 'Daft Punk, Tokio Hotel, Joji & The Weeknd' },
    { role: 'Agradecimientos', name: 'Para ti, 2000 años en el futuro' },
  ],

  // ---- Escena 3: pensamientos de Dan (antes del celular) --------------
  thoughts1: [
    'Todo inició demasiado raro, podría decirse que ni siquiera podía ser considerado una persona, siempre viviendo en automático hasta ese día. No recuerdo haber conocido a alguien que me pareciera tan bonita.',
    'Sentí que era la niña más bonita que había conocido. No sé cuánto tiempo me quedé mirando esa foto, ni cuántas veces volví a ella después. ',
    'Solo recuerdo que, por alguna razón, me pareció que estaba viendo a alguien increíble, a una de esas personas de quien solo escuchas que existen por lo grandiosas que son pero nunca tienes la suerte de verlas con tus ojos.',
    'Brillaba tanto, opacaba al mismo sol, no podía creer que la idea de mi mujer ideal estuviera materializada en alguien de verdad, justo en frente de mi.',
    'Y todo en un dia al que ni siquierea queria ir a la uni . . . no sé qué hubiera pasado si jamás hubiera llegado a mi vida, si ese dia me hubiera despertado con más flojera que lo de costumbre o si hubiera puesto atención a la clase.',
    'Fue como una supernova o el nacimiento del universo, comenzando en la mayor tranquilidad inimaginable un estallido como nunca antes se habia visto a una escala que jamás creí experimentar.',
    'Recuerdo exactamente el día en que todo cambió...',
  ],

  // ---- Escena 4: publicaciones del feed ------------------------------
  // image: null = ilustración generada (colors + emoji) | 'mia' = retrato 3D de Mía
  posts: [
    { user: 'cafe_del_centro', likes: 67, image: '../assets/broncosaurio.png',
      colors: ['#f6c177', '#c4534e'], text: 'EL dinosaurio q le gusta pelear: el broncosaurio.' },
    { user: 'paisajes.mx', likes: 342, image: '../assets/lego.png',
      colors: ['#6ea8fe', '#3a2f6b'], text: 'Top 5 momentos mas felices de mi vida.' },
    { user: 'mia', likes: 997, image: 'mia',
      text: 'Are we dating? Are we fucking? Are we best friends?' },
  ],

  // ---- Escena 5: pensamientos tras ver a Mía -------------------------
thoughts2: [
    'Supongo que todo comenzó con un mensaje. No tenía demasiadas razones para pensar que algo extraordinario pudiera salir de aquella conversación, pero tampoco necesitaba una sola para intentarlo.',
    'Era tan bonita como me la había imaginado, aunque nunca pude hacer que se viera con mis ojos. Su una manera muy particular de hablar, cada chiste tan puntual, esos momentos donde parecia que se cruzaban nuestros corazones.',
    'Sabía hacerme reír. Es como si ambos esperaramos el siguiente mensaje incluso cuando no tienes absolutamente nada que decir.',
    'Cada vez que aparecía una notificación suya sentía algo parecido a abrir un regalo de Navidad. No importaba si hablábamos de algo importante o de la tontería más insignificante del mundo. Era ella. Y, por alguna razón, eso parecía suficiente para hacerme sonreir como un pendejo.',
    'Poco a poco dejamos de ser dos personas intercambiando mensajes. Comenzamos a hablar todos los días. Despertar, revisar el teléfono, encontrarla ahí. Contarle cualquier cosa que me hubiera pasado y querer saber qué había ocurrido en el suyo.',
    'No sabía exactamente qué significaba para ella. Podía ser interés, curiosidad o simplemente que disfrutaba hablar conmigo. Pero yo ya había comenzado a guardar aquellos momentos como si fueran la parte más importante de mis días.',
    'Creo que fue entonces cuando algo cambió definitivamente. Sentía que por fin sabía qué hacer con todas aquellas emociones. Era como si hubiera encontrado una parte de mí que llevaba años dormida y que, de repente, no quisiera hacer otra cosa que acercarse a ella.',
    'Y después de tantos mensajes, llegó el momento de escuchar su voz por primera vez.',
    'Recuerdo que tuvimos nuestra primera llamada...'
],

thoughts2_5: [
    'No sé cuántas veces estuve pensando en lo bonita que era. Y no hablo únicamente de su cara, aunque, fuck, era tan linda.',
    'Había tambien algo en sus ojos que me hacía olvidar tooodoo lo que estaba haciendo. Podía mirarlos durante horas y aun así sentir necesitaba verlos una vida más. Era tan hermosa que me parecía hasta injusta, como si el mundo hubiera decidido concentrar demasiadas cosas bonitas en una sola persona.',
    'Su sonrisa era irreal. No sé cómo explicarlo sin parecer un idiota, pero había días en los que bastaba con verla sonreír para que todo lo demás perdiera importancia.',
    'Me parecía preciosa con cada outfit, cuando "improvisaba", cuando decía cosas que solamente a ella se le podían haber ocurrido. No necesitaba hacer absolutamente nada para llamar mi atención. La tenía incluso cuando no se daba cuenta.',
    'Y lo peor (o lo mejor) era que cuanto más la conocía, más cosas había de las qué enamorarme. Su humor, sus ocurrencias, su manera de expresarse, esos pequeños detalles que probablemente ella consideraba insignificantes y que yo terminaba guardando como si fueran tesoros.',
    'A veces me costaba creer que aquella niña de la fotografía fuera la misma persona con la que ahora podía hablar, reírme y compartir mis días. Había pasado de admirarla desde una pantalla a tenerla presente en mi vida. Y todavía no terminaba de acostumbrarme a la mayor suerte de mi vida.',
    'Si alguien me hubieran preguntado qué era lo que más me gustaba de ella, probablemente habría tardado demasiado en responder. No porque me faltaran razones, sino porque no sabía por dónde empezar.',
    'Estaba enamorándome de ella, ardiendo desde dentro, derritiendome de amor sin que me molestara. Y, si soy completamente honesto, tampoco tenía demasiadas ganas de intentarlo.'
],


thoughts3: [
    // 1. POR FIN ERA MÍA

    'Y entonces ocurrió. Después de tantos mensajes, tantas conversaciones y tantas noches imaginando cómo sería tenerla a mi lado, finalmente podía llamarla mi novia.',    
    'Todavía me cuesta explicar lo  mucho que significaba para mí. No era solamente estar con la niña más bonita que había conocido. Era poder decir que esa persona que tanto había admirado también había elegido compartirsu corazoncito conmigo.',
    'No sé si alguna vez fui capaz de hacerle entender lo estúpidamente feliz que me hacía. Había algo en la manera en que podía cambiarme el día con un mensaje, una llamada o cualquier pequeña muestra de cariño.',    
    'Quería conocerlo todo de ella. Sus gustos, sus manías, sus historias, las cosas que la hacían reír y también que la molestaban. Quería estar presente en sus días, incluso en los más aburridos. No necesitaba que ocurriera algo extraordinario; me bastaba con que ocurriera con ella.',

    // 2. LAS PRIMERAS GRIETAS
    'Pero querer tanto a alguien no significa saber cómo quererla.',
    'Empezamos a discutir. A veces por cosas pequeñas, otras por asuntos que parecían crecer mucho más de lo que cualquiera de los dos esperaba. No siempre sabía cómo explicarme, no siempre sabía escuchar y hubo ocasiones en las que terminé haciendo daño precisamente a la persona que más quería cuidar.',    
    'Aun así, después de cada discusión, yo seguía viendo a la misma niña de la que me había enamorado, a mi niña. Seguía recordando su sonrisa, sus bromas y todas esas pequeñas cosas que me habían hecho querer estar ahí.',  
    'No voy a fingir que todo fue perfecto. Tampoco quiero convertir nuestros errores en competencia para decidir quién quiso más o quién tuvo la culpa. Éramos dos personas intentando sostener algo que, por momentos, no sabíamos cómo manejar.',    
    'Y entonces llegó el día en que dejamos de ser novios. . .',
    'Recuerdo haber terminado las cosas por mensaje, en medio de una discusión. Durante mucho tiempo me pesó la manera en que lo hice. No sé si en aquel instante entendía realmente lo que estaba haciendo, pero sí recuerdo que después deseé haber encontrado otra forma de decirlo.',

    // 3. LO QUE QUEDÓ DESPUÉS

    'Pensé que perder la relación significaba perderla por completo. Y quizá por eso, cuando volvimos a hablar, me aferré tanto a la posibilidad de conservarla de alguna manera.',
    'Ya no éramos lo que habíamos sido, pero seguía existiendo algo que me hacía querer saber de ella. Me importaba cómo estaba, qué hacía, qué cosas le emocionaban. Incluso cuando intentaba convencerme de que debía tomar distancia, una parte de mí seguía buscándola en las pequeñas cosas, en todas para ser honesto.', 
    'Hubo momentos en los que me dolió verla seguir con su vida, especialmente cuando sentí que alguien más podía ocupar un lugar que yo todavía no había terminado de abandonar.',    
    'Hice cosas que, vistas desde fuera, quizá parecían exageradas. Recuerdo incluso haber intentado reparar nuestra amistad ofreciéndole unas skins de overwatch. No sé si aquello tenía demasiado sentido, pero en mi cabeza era una manera de demostrarle que todavía me importaba.',
    'Supongo que no sabía cómo dejar de quererla sin sentir que también estaba renunciando a todo lo que alguna vez había significado para mí.',
  
    // 4. VOLVER A ENCONTRARLA

    'Pasó el tiempo. Casi dos años sin tenerla realmente en mi vida. Y, aunque la distancia terminó convirtiéndose en costumbre, nunca pude decir que aquella historia me hubiera sido indiferente.',  
    'Hasta que volvimos a hablar.',
    'No sé cómo describir lo extraño que fue encontrar nuevamente a alguien que había pertenecido a una parte tan importante de mi vida. Era Mía, por supuesto. Pero también era alguien a quien llevaba muchísimo tiempo sin conocer.',
    'Había pasado tanto tiempo que quizá debí acercarme con más calma. Pero ¿cómo se supone que uno debe actuar cuando vuelve a tener enfrente a alguien que alguna vez significó todo para mí?',
    
    'Y entonces llegó la idea de vernos.',
    'Volver a verla. Esta vez no desde una fotografía, ni una conversación perdida entre mensajes, ni un recuerdo al que pudiera regresar cuando quisiera. Quería estar ahí, frente a ella, y yo me importaba recorrer cualquier camino para poder encontrarme nuevamente con ella.',
    'No todo era igual que antes. Yo tampoco era el mismo. Pero todavía había una parte de mí que quería creer que podíamos escribir algo distinto, que quizá esta vez sabríamos hacerlo mejor.',
    'Por un momento, volver a tenerla cerca se sintió como recuperar algo que había creído perdido.'
],

  // ---- Texto tras el autobús, antes de tocar el timbre -------------------
  thoughts4: [
    'Bajé del camión con las piernas temblando, y el aire de Cuernavaca se sentía contaminadamente diferente.',
    'Caminé por calles que no sé nombrar, siguiendo un punto azul en el mapa, con el corazón golpeándome en las costillas.',
    'Y de pronto estoy aquí, frente a una puerta negra que se parece a todas las puertas, pero que detrás tiene a lo más importante en mi vida.',
    'Quiero llorar, pero no quiero que me vea así, si pudiera solo abrazarla, podría superar todo esto.',
    '¿Verdad?',
  ],

  // ---- Escena 6: chat con Mía ----------------------------------------
  // from: 'me' = D (Dan, bocadillo azul a la derecha) | 'mia' = M (Mía, a la izquierda)
  // nervous: (opcional, 0..1) las manos empiezan a temblar con ese nivel al aparecer el mensaje
  chatName: 'Mía',
  chat: [
    { from: 'me',  text: 'Neta me muero porque seas mi novia pero tengo miedo de que me rechaces', nervous: 0.22 },
    { from: 'mia', text: 'No hay manera de que te rechace' },
    { from: 'me',  text: 'Entonces somos... ¿novios?', nervous: 0.3 },
    { from: 'mia', text: 'Sí, bot' },       // <- tras este mensaje: temblor fuerte + latidos + desenfoque
  ],

  endText: 'Basado en hechos reales.',
};
