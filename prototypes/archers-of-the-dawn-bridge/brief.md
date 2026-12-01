# Game Brief: Archers of the Dawn Bridge

## In your words
Juego de acción vertical para móvil (pantalla en vertical), estilo crowd shooter.
Tema: fantasía épica. Eres un arquero elfo con armadura dorada y élfica sobre un puente
de piedra en un reino de fantasía. Tu escuadrón dispara flechas automáticamente hacia arriba
y tú te mueves de izquierda a derecha para elegir a qué carril apuntar.
Tres carriles:
- Izquierdo: una fila de estandartes/runas con valores (+1, +2, -1, -3, x2). Al romperlos con
  flechas sumas o restas arqueros a tu escuadrón. Los negativos castigan apuntar sin pensar.
- Centro: una horda interminable de orcos que avanza sin parar hacia ti. Cada cierto tiempo
  aparece un jefe (troll gigante, ogro con armadura) con barra de vida. Si te alcanzan, pierdes.
- Derecho: jaulas de madera y hierro con elfos prisioneros. Cada jaula tiene un contador que baja
  con cada flecha; al llegar a 0 se abre y libera aliados o mejoras (arco de fuego, flechas triples,
  un caballero elfo, un águila).
La tensión central: crecer (izquierda/derecha) o defenderte (centro) mientras la horda avanza.
Muchos números flotantes, chispas, partículas, sensación de ejército creciendo. Partidas de 1-2 min.
Nada de nombres ni lugares de Tolkien; fantasía original.
Quiero que sea muy llamativo y adictivo. Más adelante irá a Play Store.
1. Run: tu eliges
2. Between runs: cada partida empieza de cero
3. Feel: marea de muchos orcos debiles
4. Look: tu eliges
5. Challenge: tu eliges
6. Controls: tu eliges
After the questions: vamos a empezar hacerlo y despues vamos mejorando y despues vamos agregando
niveles, esos nuevos niveles seran con mas tiempo mas enemigos y mas elementos que vayamos agregando
After play: okey me gusta bastante la idea pero ahora quiero que le agreguemos graficos que se vea mejor mas real como haemos esto ? pero la tematica si esta bastante excelente
After play: Pasar a 3D (chosen over AI 2D images and improving the drawn art)
After play: la IA me hizo esas imagenes en 3 de de modelos de orgos y elfos gratuitos si te sirve como base avisame (two AI concept images: a gold-and-green elf knight with silver braided hair, a grey-green orc in spiked steel plate with an axe and a wooden shield)
After play: me gusta pero siento que se sigue viendo feo tenemos que hacerlo mas real que se vean mas cerca que se vea mas grande que necesito hacer para que hagas eso algo que no me gusta es que los anuncios de que viene el troll o etc salen en todo el medio de la pantalla y tapa la visión
After play: mira se sigue viendo el mensjae en el medio esta bien entonces así pero que sea mas claro para que no tape la pantalla, a demas quiero que se vea mas cerca aun ya que se ve bastante lejos aun a mi criterio
After play: ya guarde el .glb del arquero generado en 3d por trellis (assets/models/elf_archer.glb, made with TRELLIS from the person's archer image; Meshy, Tripo and Rodin all charged to download)
After play: el resultado no es el mas bonito me imagino porque la imagen en tres d no esta tan buena veredad ?
After play: así se ve beno si hacerlo estilizado es mas facil que hacerlo realista en tres d adelante
After play: que tengo que hacer para que se aparezca a lo que te pase en las imagenes uqe te basaras que son los juegos de last z
After play: (Mixamo) ya ambas las puse en model (Erika Archer with Standing Aim Idle 01 and a shoot clip)
After play: si recoloreala mientras busco algo como un ogro
After play: este me aparece pero solo con esa animación sirve (Warrok W Kurniawan); ya estan en models (Mutant Walking, Mutant Run)
After play: como hago para agarrar la animación atacando ? ademas quiero que el juego se vea mas cerca puedes ir haciendo eso mientrs me dice como hago para agarrar una animacion de ese personaje atacando
After play: quiero hacer mis figuras yo (own elf archer: Krea 3 image, TRELLIS mesh, Mixamo rig with Standing Aim Idle 01; bow built in code after the person's Krea bow concept, since TRELLIS failed on it)
After play: quiero que las arqueras se muevan de lado (Standing Aim Walk Left/Right, In Place, plus Standing Aim Recoil for the shot)
After play: si hazlo mas brillo y hacer mas visible el arco y tambien haces los commits
After play: ya agregue a model el paladin como pediste (Paladin W/Prop J Nordstrom, Sword And Shield Idle and Slash)
After play: ya coloque el orco corriendo y atacando (own orc grunt: AI image with the weapons removed, TRELLIS mesh, Mixamo rig with a run and an attack clip; the axe built in code)
After play: las banderas y las jaulas quiero que esten mas laterales, que en la pantalla principal se medio vean y yo tenga que moverme mas lateralmente; el medio mas ancho para que vengan mas orcos; los orcos cuando lleguen donde estan las elfas ataquen
After play: integra el troll (own cave troll: AI image, TRELLIS, Mixamo walk and attack; club in code); antes de empezar la partida que salga un orco y toque un cuerno de los que tocan en las peliculas, y ahi que empiece la guerra (horn synthesized in code, not recorded)
After play: aqui al principio mira que el troll sale con el palo en la mano pero no se le ve bien
After play: no se ve bien aun mientras lo arreglas quiero que ahora me des el promt para generar en gemini el ogro
After play: el garrote esta perfecto el detalle es que se ve que no lo esta agarrando con la mano sino que le atraviesa la mano
After play: borra los glb que ya no se usen y cualquier archivo que no utilicemos; borra los warrok; ya estan el ogro walk y el ogro jump attack

**Pitch:** A golden elf archer squad holds a stone bridge: slide between rune banners that grow your army, cages that free heroes, and an endless orc tide that must never reach you.

**Genre:** crowd shooter / auto-shooter lane runner (survivors-like horde + arcade growth)

**Controls:** drag (finger or mouse) anywhere to slide the squad left/right; arrow keys / A-D too. Arrows fire on their own, straight up from each archer *(provisional)*

**Question:** is the grow-or-defend choice between three lanes tense and fun for a 90-second run?

**Hooks:** three lanes, one squad: where you stand decides whether you grow (runes), gain power (cages) or survive (horde). The army visibly multiplies on screen.

**Intent:** payoff builds (you said: "sensación de ejército creciendo")

## Look and references
- Look *(provisional)*: bright, glossy mobile-ad fantasy. Mood: epic and sunny, a golden army against a green tide. Shapes: elves slim and tall with pointed helms and long bows; orcs squat, hunched and wide with tusks and jagged blades; trolls huge and lumpy; ogre boxy, plated in iron. Palette: gold and white for the player (brightest), sickly green and dark brown for orcs, warm sandstone bridge, deep teal river and misty violet cliffs behind (held darker and narrower), rune blue (+) and blood red (−), ember orange for fire. Shadows cool violet, light warm gold. Detail goes on the squad, the boss and the number pops, and is kept out of the background. Rules: drawn canvas shapes with a dark soft outline, two-tone cel shading plus glow. Signature: every arrow leaves a thin golden light-trail, and the squad's growth flashes as a rising ring of gold motes.
- References: the person's two AI concept images (elf: ornate gold plate over an emerald tabard, silver braided hair; orc: grey-green skin, spiked steel pauldrons and breastplate, fur trim, wooden shield) for the palette and armour; hybrid-casual "crowd count" mobile ads (the + / − gates, the swelling crowd); Vampire Survivors (auto-fire, horde pressure, power you can see).
- View: 3D (three.js), stylized: chibi proportions (big heads, round bodies), toon shading in three flat tones, a dark ink outline on every figure, saturated colours; elves in gold helms with crests over emerald cloaks, round green orcs with steel plate. All figures built in code (the TRELLIS archer is kept in assets/models/ but not used). Light, fog and the dawn sky as before. · Camera: fixed, tilted top-down looking up the bridge, following the squad sideways; things come from the far end and grow as they near. Portrait 9:16, letterboxed on desktop. HUD, numbers and sparks on a 2D layer over the 3D.
- Every figure drawn: no emoji, no plain circles.

## First minute
The squad of 3 archers stands at the near end of the bridge, already firing. A rune banner row "+2 | −1" slides down the left lane; a few slow orcs trickle down the centre. A drag hint pulses. The player slides left, shreds "+2" and sees 2 new archers drop in with a gold ring and a big "+2". A cage "12" appears on the right; sliding over, the count ticks down with sparks, and it bursts open to free a knight elf. Around 20 s the horde thickens and the player must snap back to centre: the doubled volley mows the line in a spray of numbers. The hook pays off there.

## Challenge
Hyena riders join the horde at 12 s. From then on, half of the regular horde and surge spawns are mounted. Riderless hyenas join the regular horde at 38 s. The first major surge comes at ~30 s. The wider bridge uses darker stone for the rune and cage lanes. Larger archer squads and allied eagles bring more enemies each second, bigger surges, and attacks spread farther across the bridge. The Troll mid-boss walks in at ~45 s and the Armored Ogre final boss at ~80 s *(provisional)*. The ogre tracks the squad sideways near the front and only strikes once in reach. Each orc that reaches the squad stops, closes in and strikes again and again, each blow killing archers equal to its strength; squad at 0 ends the run; a boss that reaches the squad stops and smashes archers with each blow. Each run opens with an orc sounding a war horn. On victory, choose and save one perk for Level 2: +2 starting archers, fire arrows for 10 seconds, or 25% fewer hits for the first cage. A loss restarts with one tap. Later levels: longer, more enemies, new elements.

## Core loop
- Slide into a lane: runes change the squad count, cages free allies and upgrades, centre kills orcs.
- More archers = more arrows = faster cages and a stronger defence.
- The horde keeps thickening, so every second spent growing is a second the centre is undefended.
- Survive the clock and kill the final boss to win; fall and restart at once.

## Goal & fail state
- Win: survive the ~90 s run and defeat the Armored Ogre *(provisional)*.
- Lose: squad reduced to 0 (orcs and bosses that reach the squad keep striking it).

## Features
- [x] Portrait 3-lane bridge; squad slides by drag/keys and auto-fires (arrows from each archer)
- [x] Left lane: rune banner rows (+1, +2, −1, −3, x2) with floating numbers; squad grows/shrinks visibly
- [x] Right lane: wood-and-iron cages with visible elf archers. Arrows lower the counter until the lock breaks, the door swings open and the archers run toward the squad. Rewards include more archers, fire bow, triple arrows, an elf knight, and an eagle.
- [x] Centre: endless orc horde; 4 kinds, each different (grunt, fast hyena rider, riderless hyena, orc thrower who hits archers) + Troll mid-boss and Armored Ogre final boss with health bars
- [x] Juice: sparks, hit flashes, number pops, screen shake on boss hits, gold motes on growth
- [x] Timer, squad count, score, best score kept between visits; win/lose screen with one-tap restart
- [x] Every tuning value in config.js (timings, spawn rates, rune values, cage counts)

## Your systems
- rune banners that add/remove archers · in the slice
- the orc horde with bosses · in the slice
- prisoner cages with allies and upgrades · in the slice
- levels with more time, enemies and elements · later

## Keep
- la tematica si esta bastante excelente; me gusta bastante la idea *(you said)*

## Avoid
- Last Z's name, art, characters and UI: the genre's look (realistic 3D crowds, number gates) is fine, a copy is not
- los anuncios de que viene el troll o etc salen en todo el medio de la pantalla y tapa la visión *(you said)*: announcements stay small, up in the sky under the HUD, as light see-through text (que sea mas claro para que no tape la pantalla)
- Tolkien names, places and characters; original fantasy only
- permanent upgrades between runs: each run starts from zero

## Out of scope
- More levels (longer, more enemies, new elements) → grow it
- Play Store build: this runs in the phone's browser; touch controls are built from your words but no check plays them (not tested yet)
- Online leaderboards → needs a server: not built yet
- Ads and paid boosts → not built yet

## Build order
1. The slice: one 90 s run on the bridge, all three lanes live, the 4 orc kinds, the Troll and the Ogre, win by killing the Ogre, lose at 0 archers.
2. Tune feel and pacing after play.
3. Grow it into levels.

---
**Kill condition:** if after two tuning rounds the side lanes never feel worth the risk of leaving the centre.

**Who it's for / what they feel:** mobile players in short sessions; the rush of a tiny squad becoming an army that floods the bridge.

**Games you love / don't:** the hybrid-casual crowd-count shooter ads (you said)
