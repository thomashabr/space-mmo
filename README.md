# Vesmírná hra (prototyp)

![Bitva o soustavu Campfire: vlajková loď frakce Mara pod palbou](docs/battle.jpg)

Galaxie se sedmi soustavami, dvě frakce ve válce, příběh o osmi kapitolách a raid na jeho konci. Hráč létá jednou ze čtyř lodí, těží, obchoduje, skáče mezi planetami i hvězdami a každou hodinu se může přidat k bitvě celých flotil. Ze všeho, co zničí, něco vypadne, a z toho si loď vylepšuje.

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
| Skok k úkolu | J | kříž nahoru | tlačítko, když je kam skočit |
| Skok do bitvy | B | | klepnutí na řádek o bitvě |
| Prodej nákladu | T | kříž dolů | klepnutí na cenu |
| Mapa | M | Back | ikona planety |
| Pauza | Esc, P | Start | tlačítko |

Na mapě přepíná mezi soustavou a galaxií klávesa G, kolečko myši nebo odkaz pod nadpisem.

## Lodě

| Loď | Cena | Úroveň | Nákladový prostor |
| --- | --- | --- | --- |
| **Ironclad**, křižník se dvěma čelistmi kolem děla | na začátku | 1 | 40 |
| **Saturn**, štíhlé tělo v zářícím prstenci | 45 000 | 6 | 30 |
| **Obelisk**, čepel, která letí nastojato | 180 000 | 12 | 90 |
| **Kraken**, krunýř s pěti rameny kolem malé hvězdy | 1 000 000 | 20 | 120 |

Zbraně, motory a laky pasují na všechny. Co jednou koupíš, zůstane ti: měnit díly nic nestojí a zničením lodi o ně nepřijdeš. Loď, zbraň i motor mají pět stupňů a vylepšují se v dílně, lak mění jen vzhled.

## Kořist

Z každé zničené lodi, věže i kamene něco vypadne. Zkušenosti a karáty doletí samy, materiál se začne přitahovat z 600 metrů.

- **Ruda** (železo, led, sklo, krystaly) se prodává nebo nosí na úkoly. Těžením jí z kamene dostaneš dvakrát víc než rozstřílením.
- **Scrap, Coils a Star seeds** jsou na vylepšování v dílně. Čím větší loď, tím vzácnější kořist.
- **Trofeje** z raidu dílna neprodává: Ball Lightning, Solar Wind a lak Firebird.

Kdo nechá loď zničit, přijde o náklad. Zůstane na místě a dá se pro něj vrátit.

## Válka frakcí

Proti sobě stojí **Vela** (rychlé lodě, silné štíty) a **Mara** (silné pancíře, velká děla). Stranu si hráč vybere hned na začátku a v hangáru ji může kdykoli změnit.

- Každá frakce má jednu soustavu, o kterou nepřijde: Vela Lighthouse, Mara Nursery. O Campfire, Duet a Metronome se bojuje. Kdo je zrovna drží, ukazuje mapa.
- Na nepřátelském území hlídkují válečné lodě druhé strany, všude jinde piráti. Doma na hráče čeká doprovod.
- **Každou celou hodinu** se bitva přesune do další soustavy. HUD ji hlásí pod úkolem a klávesa B do ní skočí.
- V bitvě se sbírají body za zničené lodě. S tisícem bodů padne štít nepřátelské vlajkové lodě. Pak je čas zničit projektory a reaktor, než uteče.
- Druhá výhra ve stejné hodině vynáší asi třetinu, prohra osminu.

Vlajkové lodě Meridian a The Hunger měří skoro kilometr a půl.

## Galaxie

- Do šesti soustav se skáče hyperpohonem, zadarmo a hned od začátku. Čím dál hvězda je, tím delší je tunel.
- Do sedmé, The Maw, žádný pohon nedoletí. Vede tam jen brána u přístavu, kterou hráč v příběhu opraví.
- Čím dál od domova, tím silnější nepřátelé. Úroveň píše mapa u každého místa.

### Jak přidat soustavu

1. Zkopíruj soubor podobné soustavy v `src/sim/systems` a napiš do něj planety, místa, suroviny a hlídky.
2. V `src/sim/types.ts` přidej její jména do `SystemId`, `PlanetId` a `PlaceId`.
3. V `src/sim/atlas.ts` ji přidej do `CHARTS`, `PLANETS` a `PLACES`. V `CHARTS` má i polohu v galaxii.
4. `npm run typecheck` vypíše, co ještě chybí: jména v `src/content/galaxy.ts`, vzhled v `src/content/looks.ts` a mlhovinu v `src/content/nebulae.ts`.
5. `npm test` ověří, že se tam dá doletět a že žádná planeta nestojí v cestě.

Na mapě se nová soustava objeví sama a její jméno si najde volné místo. Aby se o ni bojovalo, přidej ji do `FRONTS` v `src/sim/war.ts`.

## Hejno a obchod

Obchodní lodě a hlídky patří k sobě a říkají si The Flock. Na lodi, na mapě i u cen mají stejný znak, ptáka dvěma tahy.

- **Pelican** vozí těžký náklad, **Magpie** všechno, co se třpytí, a **Kestrel** je hlídka.
- Stanice jsou dvě: Harbor doma a Teahouse v soustavě Campfire. Tam lodě přilétají, stojí u ramen a odlétají pořád, jinde potkáš obchodníka jen občas.
- Prodává se stanici zblízka nebo obchodníkovi, který letí kolem. Stanice platí víc než kurýr v hangáru, každá jinak, a ceny píše mapa. Co jim zrovna dochází, vykupují za jedenapůlnásobek.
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
| Výkupní ceny kurýra v hangáru | `ORE_PRICES` v `src/sim/config.ts` |
| Místa, vzdálenosti, hlídky, suroviny | `src/sim/systems/*.ts` |
| Jak často létají obchodníci a piráti | `TRAFFIC` v `src/sim/config.ts` |
| Odměny za záchranu a tresty za přepadení | `MAYDAY` a `LAW` v `src/sim/config.ts` |
| Útoky a časy bosse | `RAID`, `RINGS`, `CAGE`, `NOVA`, `DASH` a `EMBERS` v `src/sim/config.ts` |

### Vzhled

| Co | Soubor |
| --- | --- |
| Mlhoviny a nálada soustav | `src/content/nebulae.ts` |
| Barvy hvězd, planet, rud a míst | `src/content/looks.ts` |
| HUD obou frakcí | tokeny na začátku `src/hud/hud.css` |
| Tváře v rádiu | `public/faces/*.webp` |
| Kresba laků | `public/livery/*.svg` |
| Lesk laků a tovární barvy lodí | `src/render/ships/paint-shop.ts` |
| Barvy flotil, hlídek a obchodníků | `src/render/ships/fleet/coats.ts` |
| Barvy stanic, brány, vraku a pirátských obrů | `src/render/structures/coats.ts` |

**Tvář** je obrázek 1280 × 320 bodů se čtyřmi políčky vedle sebe: zavřená pusa, pootevřená, otevřená a mrknutí. Je v odstínech šedé, barvu jí dá rádio.

**Lak** je SVG 1024 × 1024 se čtyřmi čtverci: nahoře hlavní a druhá barva, dole akcent a tmavé části. Každý čtverec se na trupu opakuje jako dlaždice, takže jeho okraje musí navazovat. Dá se upravit ve Figmě, jen rozmístění čtverců musí zůstat.

## Jak je to poskládané

- `src/sim`: pravidla hry bez grafiky. Nesmí sahat na Three.js ani na prohlížeč, později poběží na serveru. Každá soustava má vlastní soubor v `systems`.
- `src/render/space`: mlhoviny, slunce, planety, pulsar, černá díra a galaxie na mapě
- `src/render/field`: nekonečné pole kamenů a prachu kolem lodi
- `src/render/ships`: všechno, co létá
  - `kit` je stavebnice trupů a plátů, `finish` materiály a laky
  - `hulls` čtyři lodě hráče, `guns` a `engines` vyměnitelné díly, `bridge` můstek zevnitř
  - `fleet` piráti, hlídky, obchodníci a válečné lodě
  - `titans` vlajkové lodě, staví se na pozadí ve vlastním vlákně
  - `mounted` věže a generátory obřích lodí, `reborn` pták po znovuzrození
- `src/render/structures`: brána, stanice, vrak, pirátské obří lodě a `firebird`, tělo bosse
- `src/render/raid` a `src/render/war`: útoky bosse a salvy vlajkových lodí
- `src/hud`: HUD v HTML a SVG
- `src/ui`: volba strany, hangár, dílna, mapa, kořist z raidu, pauza
- `src/input`: myš, klávesnice, dotyk, gamepad

## Kontrola

```bash
npm test && npm run lint && npm run build
```

`?quality=phone`, `tablet` nebo `high` za adresou vynutí kvalitu grafiky.
