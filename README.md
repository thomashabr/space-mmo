# Vesmírná hra (prototyp)

![Bitva o soustavu Campfire: vlajková loď frakce Mara pod palbou](docs/battle.jpg)

Galaxie s deseti soustavami, dvě frakce ve válce, příběh o osmi kapitolách a raid na jeho konci. Hráč létá jednou ze čtyř lodí, volně cestuje mezi planetami, těží, obchoduje a každou hodinu se může přidat k bitvě celých flotil. Všechny cesty vedou do obřího létajícího města, kde se nakupuje, staví a prodává.

![Město The Chandelier a jeho menu](docs/city.jpg)

Hra mluví anglicky, tenhle návod česky.

## Spuštění

```bash
npm install
npm run dev
```

Hra běží na http://localhost:3020 a postup si pamatuje v prohlížeči.

Na telefonu nebo iPadu ve stejné Wi-Fi:

```bash
npm run phone
```

Terminál vypíše adresu u slova Network, tu otevři v telefonu. Na iPhonu přes Sdílet → Přidat na plochu zmizí lišta prohlížeče.

Na vyzkoušení všeho najednou je druhý pilot s úrovní 20 a pěti miliony: http://localhost:3020/?rich. Peníze a materiál má při každé návštěvě znovu plné. Má vlastní postup, tvůj zůstane, jak je.

## Ovládání

Myš je pohled. Rozhlížíš se kolem lodi a loď letí tam, kam se díváš. Děla se natáčejí sama a střílí na kříž uprostřed.

| | Počítač | Gamepad | Telefon |
| --- | --- | --- | --- |
| Pohled a míření | myš, šipky | pravá páčka | pravý palec kdekoli |
| Let | W S dopředu a zpátky, A D do stran, Q E dolů a nahoru | levá páčka, LB RB | levý palec kdekoli |
| Palba a těžba | levé tlačítko myši, mezerník | RT | tlačítko, dá se s ním i mířit |
| Raketa | pravé tlačítko myši, F | LT, B, X | tlačítko |
| Boost | Shift | A | tlačítko |
| Letět dál bez držení | R | | |
| Blíž a dál od lodi | kolečko myši | | |
| Kapitánský můstek | V | Y | oko |
| Volný let soustavou | C | kříž doprava | tlačítko se šipkou |
| Skok k úkolu | J | kříž nahoru | tlačítko, když je kam skočit |
| Skok do bitvy | B | | klepnutí na řádek o bitvě |
| Přistání ve městě, prodej nákladu | T | kříž dolů | klepnutí na nabídku |
| Mapa | M | Back | ikona planety |
| Pauza | Esc, P | Start | tlačítko |

Na mapě přepíná mezi soustavou a galaxií klávesa G, kolečko myši nebo odkaz pod nadpisem.

## Město The Chandelier

Visí u planety Amber v domovské soustavě, začíná se v něm a po zničení lodi se do něj hráč vrací. Zvenku se přistává v dokovacím prstenci, z pauzy se dá vrátit odkudkoli.

- **Shipyard, Guns, Engines, Paint:** nákup, výměna a vylepšování dílů. Každý díl je na lodi vidět ještě před koupí.
- **Foundry:** ruda se taví na tři materiály (Plating, Optics, Coolant) a z nich se staví lodě, zbraně a motory. Na každý díl je potřeba plán. Některé mají u sebe kapitáni pirátů, ostatní se dají koupit. Postavený díl vyjde levněji než koupený a je rovnou o stupeň lepší.
- **Market:** prodej rudy, najednou nebo po druzích.
- **Exchange:** burza, kde kapitáni mění, co mají, za to, co potřebují. Nabídky se mění každou hodinu a každá platí jen jednou.
- **Pilot:** strana ve válce, úroveň, zásoby a přehled ovládání.

Kapitány na burze zatím hraje počítač. Obchod mezi skutečnými hráči potřebuje server.

## Volný let a náhodná setkání

Klávesa C rozjede loď napříč soustavou. Letí se, kam se hráč dívá, a dalším stiskem kdekoli zastaví. Místa, ke kterým míří, si ji přitáhnou sama.

Cestou je chvíli klid a pak senzory něco zachytí. Kdo chce, zastaví a podívá se. Piráti nečekají a vytáhnou loď z letu sami. Potkat se dá přepadení, past, nouzové volání, karavana, skrýš s kořistí, bohaté kameny, bludné věci, šarvátka frakcí, obří nákladní loď a kapitán pirátů, na kterého je vypsaná odměna.

Každá soustava má vlastní směs setkání a vlastní piráty:

| Soustava | Piráti | Čím jsou jiní |
| --- | --- | --- |
| Jewel Box | The Pawnbrokers | obyčejní, na začátek |
| Campfire | The Moths | křehcí, rychlí a je jich moc |
| Nursery | The Big Kids | brokovnice na blízko |
| Lighthouse | The Wreckers | pomalí a obrnění |
| Duet | The Hecklers | schovaní za silnými štíty |
| Metronome | The Overtime | jedna tvrdá rána za sekundu, projde i štítem |
| The Maw | The Undertakers | granáty, které vybuchnou i kolem |
| Birdcage | The Cats | střely zatáčejí za cílem |
| Aquarium | The Piranhas | celá hejna |
| China Shop | The Bulls | žádný štít, hodně železa a pořád ve spěchu |

## Lodě

| Loď | Cena | Úroveň | Nákladový prostor |
| --- | --- | --- | --- |
| **Ironclad**, křižník se dvěma čelistmi kolem děla | na začátku | 1 | 40 |
| **Saturn**, štíhlé tělo v zářícím prstenci | 45 000 | 6 | 30 |
| **Obelisk**, čepel, která letí nastojato | 180 000 | 12 | 90 |
| **Kraken**, krunýř s pěti rameny kolem malé hvězdy | 1 000 000 | 20 | 120 |

Zbraně, motory a laky pasují na všechny. Co jednou koupíš, zůstane ti: měnit díly nic nestojí a zničením lodi o ně nepřijdeš. Loď, zbraň i motor mají pět stupňů a vylepšují se ve městě, lak mění jen vzhled.

## Kořist

Něco vypadne ze všeho, co zničíš: z lodí, věží, kamenů i z věcí, které vesmírem jen tak létají. Zkušenosti a karáty doletí samy, materiál se začne přitahovat z 600 metrů.

- **Ruda** (železo, led, sklo, krystaly, nektar, perly, kobalt) se prodává, taví nebo nosí na úkoly. Těžením jí z kamene dostaneš dvakrát víc než rozstřílením.
- **Scrap, Coils a Star seeds** jsou na vylepšování a stavbu. Čím větší loď, tím vzácnější kořist.
- **Trofeje** z raidu se nedají koupit ani postavit: Ball Lightning, Solar Wind a lak Firebird.

Kdo nechá loď zničit, přijde o náklad. Zůstane na místě a dá se pro něj vrátit.

## Co létá vesmírem

Kameny jsou jen část. Mezi nimi létá devatenáct dalších věcí, po jedné i ve skupinách. Co je zrovna na mušce, napíše HUD vedle kříže.

- **Ztracené:** bedny, palivové nádrže, staré satelity, záchranné moduly a vraky
- **Živé a ledové:** hvězdné medúzy, rejnoci, komety a sněhové vločky
- **Nevysvětlitelné:** papírové lampiony, ozubená kola, peří, zvony, chmýří pampelišek, lodě v láhvi a porcelán

Palivová nádrž po zásahu vybuchne a vezme s sebou všechno kolem, i další nádrže. Medúzami, rejnoky a peřím se dá proletět, do ostatního loď narazí.

## Válka frakcí

Proti sobě stojí **Vela** (rychlé lodě, silné štíty) a **Mara** (silné pancíře, velká děla). Stranu si hráč vybere hned na začátku a ve městě ji může kdykoli změnit.

- Každá frakce má jednu soustavu, o kterou nepřijde: Vela Lighthouse, Mara Nursery. O Campfire, Duet a Metronome se bojuje. Kdo je zrovna drží, ukazuje mapa.
- Na nepřátelském území hlídkují válečné lodě druhé strany, všude jinde piráti. Doma na hráče čeká doprovod.
- **Každou celou hodinu** se bitva přesune do další soustavy. HUD ji hlásí pod úkolem a klávesa B do ní skočí.
- Boj se drží kolem hráče a velitel mu dává rozkazy: zastavit bombardéry, porazit eso, krýt poškozenou loď.
- V bitvě se sbírají body za zničené lodě. S tisícem bodů padne štít nepřátelské vlajkové lodě. Pak je čas zničit projektory a reaktor, než uteče.
- Druhá výhra ve stejné hodině vynáší asi třetinu, prohra osminu.

Vlajkové lodě Meridian a The Hunger měří skoro kilometr a půl.

## Galaxie

- Do devíti soustav se skáče hyperpohonem, zadarmo a hned od začátku. Čím dál hvězda je, tím delší je tunel.
- Do desáté, The Maw, žádný pohon nedoletí. Vede tam jen brána u přístavu, kterou hráč v příběhu opraví.
- Čím dál od domova, tím silnější nepřátelé. Úroveň píše mapa u každého místa.
- O tři soustavy na okraji se nikdo nepere a každá má surovinu, která jinde není:

| Soustava | Co tam je | Surovina | Nepřátelé |
| --- | --- | --- | --- |
| **Birdcage** | hvězda zavřená v ptačí kleci a ztracený klíč od ní | nektar | úroveň 4 až 9 |
| **Aquarium** | místo oblohy vodní hladina, stanice a kostra velryby | perly | úroveň 5 až 10 |
| **China Shop** | obloha slepená zlatem, rozbitá planeta a vrták, který ji rozbil | kobalt | úroveň 8 až 12 |

![Zleva Birdcage, Aquarium a China Shop, z každé soustavy dvě místa](docs/systems.jpg)

### Jak přidat soustavu

1. Zkopíruj soubor podobné soustavy v `src/sim/systems` a napiš do něj planety, místa, suroviny a hlídky.
2. V `src/sim/types.ts` přidej její jména do `SystemId`, `PlanetId` a `PlaceId`.
3. V `src/sim/atlas.ts` ji přidej do `CHARTS`, `PLANETS` a `PLACES`. V `CHARTS` má i polohu v galaxii.
4. `npm run typecheck` vypíše, co ještě chybí: jména v `src/content/galaxy.ts`, vzhled v `src/content/looks.ts` a mlhovinu v `src/content/nebulae.ts`.
5. `npm test` ověří, že se tam dá doletět a že žádná planeta nestojí v cestě.

Na mapě se nová soustava objeví sama a její jméno si najde volné místo. Aby se o ni bojovalo, přidej ji do `FRONTS` v `src/sim/war.ts`.

### Jak přidat další věci

Jméno vždycky patří do `src/sim/types.ts`. `npm run typecheck` pak vypíše, kde všude ještě chybí text, barva, cena nebo zvuk.

- **Létající věc:** jméno do `FlotsamKind`, velikost a výdrž do `src/sim/flotsam/kinds.ts`, kořist do `FINDS` v `src/sim/loot.ts`. Model patří do `src/render/flotsam/models` a do seznamu v `src/render/flotsam/yard.ts`. Kde a jak často se objeví, říká `drift` v souboru soustavy.
- **Skupina věcí** (karavana, hejno, zvonkohra): jméno do `GroupKind`, rozestavění do `src/sim/flotsam/groups.ts`.
- **Surovina:** jméno do `Ore`, výkupní cena do `ORE_PRICES` v `src/sim/config.ts`. Těží se tam, kde ji místo má v `field`.
- **Tvar kamenů:** jméno do `StoneKind`, tvar do `src/sim/stones`, kresba do `src/render/field/rock-skins.ts`.
- **Obří věc**, kolem které se létá: jméno do `LandmarkKind`, nárazová tělesa do `src/sim/landmarks`, model do `src/render/structures` a do `PIECES` v `src/render/structures/colossi.ts`.

## Hejno a obchod

Obchodní lodě a hlídky patří k sobě a říkají si The Flock. Na lodi, na mapě i u cen mají stejný znak, ptáka dvěma tahy.

- **Pelican** vozí těžký náklad, **Magpie** všechno, co se třpytí, a **Kestrel** je hlídka.
- Stanice jsou tři: Harbor doma, Teahouse v soustavě Campfire a Little Castle v soustavě Aquarium. Tam lodě přilétají, stojí u ramen a odlétají pořád, jinde potkáš obchodníka jen občas.
- Prodává se stanici zblízka nebo obchodníkovi, který letí kolem. Každá stanice platí jinak a ceny píše mapa. Co jim zrovna dochází, vykupují za jedenapůlnásobek.
- Obchodníky přepadávají piráti. Kdo je odežene, dostane odměnu, a když loď nezachrání, zůstane po ní náklad.
- Omylem zasažená loď odpustí. Kdo do Hejna střílí dál, je dvě a půl minuty hledaný, jdou po něm hlídky a nikdo s ním neobchoduje.
- Dokud hráč nesplní dvě kapitoly, piráti obchodníky nepřepadají.

Nová stanice vznikne tak, že místo v `src/sim/systems` dostane orientační bod `station` a ceny v `market`. Provoz, hlídky, výkup i ceny na mapě se přidají samy.

## Raid

Za opravenou bránou spí Firebird. Probudí se, když se k němu někdo přiblíží.

1. **Křídla:** šest hořících očí na perech. Střílí ohnivé prstence, středem se dá proletět a dobije to štít.
2. **Pec:** otevře se hruď. Před zábleskem se schovej za kus brány, každý kryt vydrží jen jednou.
3. **Popel:** vrátí se menší a rychlejší. Když ho při náletu navedeš do trosek, chvíli se nebrání.

Po zničení lodi se opakuje jen poslední fáze, odlet začíná raid znovu. Z vejce vypadne vždy jedna trofej. Kdo už má všechny, dostane karáty.

## Kde co změnit

### Texty

| Co | Soubor |
| --- | --- |
| Příběh a repliky Vilmy | `src/content/story.ts` |
| Frakce, velitelé a co říkají v bitvě | `src/content/war.ts` |
| Kdo mluví v rádiu | `src/content/cast.ts` |
| Jména soustav, planet a míst | `src/content/galaxy.ts` |
| Jména a popisky létajících věcí | `src/content/flotsam.ts` |
| Texty města | `src/content/hub.ts` |
| Jména pirátů a texty náhodných setkání | `src/content/encounters.ts` |
| Jména a popisy lodí, zbraní, motorů a laků | `src/content/workshop.ts` |
| Jména obchodních lodí a co se ozývá v rádiu | `src/content/flock.ts` |
| Ostatní texty včetně ovládání a varování při raidu | `src/content/strings.ts` |

### Pravidla a čísla

| Co | Soubor |
| --- | --- |
| Co z čeho vypadne | `src/sim/loot.ts` |
| Ceny, úrovně a výkon dílů, cena vylepšení | `src/sim/parts.ts` |
| Rychlost, výdrž a palba všech lodí | `src/sim/config.ts` |
| Kolik zkušeností chce další úroveň | `stepAfter` v `src/sim/pilot.ts` |
| Co a kolik kapitola chce a kolik za ni je | `src/sim/quests.ts` |
| Odměny za zakázky a za raid | `src/sim/story.ts` |
| O které soustavy se bojuje a kdy | `src/sim/war.ts` |
| Velikost flotil, body, délka a odměny bitvy | `WAR` v `src/sim/config.ts` |
| Výkupní ceny na stanicích | `market` v `src/sim/systems/*.ts` |
| Recepty a tavení rudy | `src/sim/craft.ts` |
| Nabídky na burze | `src/sim/trading-floor.ts` |
| Jak často se něco stane a jaká je odměna | `ENCOUNTERS` v `src/sim/config.ts` |
| Co se kde potkává | `src/sim/encounters/tables.ts` |
| Síla pirátů podle soustav | `src/sim/encounters/clans.ts` |
| Rychlost volného letu | `RUSH` v `src/sim/config.ts` |
| Základní ceny rudy | `ORE_PRICES` v `src/sim/config.ts` |
| Místa, vzdálenosti, hlídky, suroviny | `src/sim/systems/*.ts` |
| Kolik kamenů a jiných věcí kde létá | `field` a `drift` v `src/sim/systems/*.ts` |
| Jak často létají obchodníci a piráti | `TRAFFIC` v `src/sim/config.ts` |
| Odměny za záchranu a tresty za přepadení | `MAYDAY` a `LAW` v `src/sim/config.ts` |
| Útoky a časy bosse | `RAID`, `RINGS`, `CAGE`, `NOVA`, `DASH` a `EMBERS` v `src/sim/config.ts` |

### Vzhled

| Co | Soubor |
| --- | --- |
| Mlhoviny a nálada soustav | `src/content/nebulae.ts` |
| Barvy hvězd, planet, rud, míst a létajících věcí | `src/content/looks.ts` |
| Barvy a písmo menu | tokeny na začátku `src/ui/ui.css` |
| Tlačítka | `src/ui/action-button.css` |
| HUD obou frakcí | tokeny na začátku `src/hud/hud.css` |
| Tváře v rádiu | `public/faces/*.webp` |
| Kresba laků | `public/livery/*.svg` |
| Lesk laků a tovární barvy lodí | `src/render/ships/paint-shop.ts` |
| Barvy flotil, hlídek a obchodníků | `src/render/ships/fleet/coats.ts` |
| Barvy stanic, brány, vraku a pirátských obrů | `src/render/structures/coats.ts` |
| Barvy klíče, velryby a vrtáku | `*_LOOK` v `key.ts`, `camp.ts`, `whale.ts`, `reef.ts`, `bull.ts` a `bull-cutter.ts` v `src/render/structures` |

**Tvář** je obrázek 1280 × 320 bodů se čtyřmi políčky vedle sebe: zavřená pusa, pootevřená, otevřená a mrknutí. Je v odstínech šedé, barvu jí dá rádio.

**Lak** je SVG 1024 × 1024 se čtyřmi čtverci: nahoře hlavní a druhá barva, dole akcent a tmavé části. Každý čtverec se na trupu opakuje jako dlaždice, takže jeho okraje musí navazovat. Dá se upravit ve Figmě, jen rozmístění čtverců musí zůstat.

## Jak je to poskládané

- `src/sim`: pravidla hry bez grafiky. Nesmí sahat na Three.js ani na prohlížeč, později poběží na serveru. Každá soustava má vlastní soubor v `systems`.
  - `encounters` jsou náhodná setkání a piráti jednotlivých soustav
  - `stones` jsou tvary kamenů, `flotsam` ostatní létající věci a `landmarks` nárazová tělesa obřích věcí
- `src/render/space`: mlhoviny, slunce, planety, galaxie na mapě a to, co má jen jedna soustava: pulsar, černá díra, klec, vodní hladina a zlaté praskliny
- `src/render/field`: nekonečné pole kamenů a prachu kolem lodi
- `src/render/flotsam`: ostatní létající věci, jejich modely a jak se rozbíjejí
- `src/render/ships`: všechno, co létá
  - `kit` je stavebnice trupů a plátů, `finish` materiály a laky
  - `hulls` čtyři lodě hráče, `guns` a `engines` vyměnitelné díly, `bridge` můstek zevnitř
  - `fleet` piráti, hlídky, obchodníci a válečné lodě
  - `titans` vlajkové lodě, staví se na pozadí ve vlastním vlákně
  - `mounted` věže a generátory obřích lodí, `reborn` pták po znovuzrození
- `src/render/structures`: město (`city`), brána, stanice, vrak, klíč, velryba, vrták, pirátské obří lodě a `firebird`, tělo bosse
- `src/render/raid` a `src/render/war`: útoky bosse a salvy vlajkových lodí
- `src/hud`: HUD v HTML a SVG
- `src/ui`: menu města (`hub`), volba strany, mapa, kořist z raidu, pauza
- `src/input`: myš, klávesnice, dotyk, gamepad

## Kontrola

```bash
npm test && npm run lint && npm run build
```

`?quality=phone`, `tablet` nebo `high` za adresou vynutí kvalitu grafiky.
