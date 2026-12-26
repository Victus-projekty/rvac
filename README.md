# Rváč

Pouliční 3D bojovka v prohlížeči. Vojta projde pět čtvrtí (Kamenice v Náchodě, náměstí v Hronově, Orloj na Horním náměstí v Olomouci, Tržnice, Střechy) a na konci každé čeká šéf Baronova gangu. Vlastní postavy, svět, zvuk i hudba; všechno se generuje v kódu, projekt nemá žádné obrázky ani nahrávky.

## Ovládání

| Klávesa | Akce |
| --- | --- |
| Šipky / WASD | pohyb |
| J (Z, Y) | úder |
| K (X) | kop |
| Mezerník (C) | skok |
| Shift | úhyb, při podržení běh |
| L (V) | kryt, těsně před ranou odražení |
| L + J | chycení, pak J koleno, K hod |
| J u věci | zvednout; s věcí v ruce J praští, K hodí, L odloží |
| I (F) | furie |
| Esc (P), M | pauza, zvuk |

Hra umí i gamepad a na telefonu dotykové ovládání.

## Vývoj

```
npm install
npm run dev      # vývojový server
npm run sim      # robot odehraje všechny čtvrti a ověří, že jdou dohrát
npm run build    # typy + sestavení do dist/
```

`/viewer.html` na vývojovém serveru ukazuje postavy a animace samostatně. `tools/motion.ts` nechá robota odehrát čtvrť a měří chyby v pohybu postav. `tools/feel.ts` měří v prohlížeči krok, skok, kameru a zpomalení při libovolném počtu snímků za sekundu. `node tools/checks.ts` zkouší komba, dosah, směr hodu, odložení a dopady, `node tools/fights.ts` překryvy postav a obtížnost ve stovce rvaček. `?shot` v adrese dovolí snímky obrazovky.

## Jak je to postavené

- `game.ts`, `moves.ts`, `stages.ts`: pravidla, 60 kroků za sekundu, bez závislosti na prohlížeči.
- `sdf.ts`, `looks.ts`, `body.ts`: modely postav z hladce spojených tvarů, kosti.
- `mat.ts`, `locks.ts`, `soft.ts`: látky, záhyby, švy a kůže; vlasy a vousy; vlající kabát, zástěra a culík.
- `poses.ts`, `anim.ts`, `ragdoll.ts`: pózy, plynulé přechody, chůze s chodidly na zemi, fyzikální pády.
- `puddles.ts`: tvar kaluží, společný pro odrazy i šplouchání.
- `things.ts`: věci, které jde sebrat, praštit s nimi a hodit je.
- `world.ts`, `textures.ts`, `models.ts`: čtvrti, povrchy, předměty.
- `kamenice.ts`: 1. čtvrť podle skutečné ulice v Náchodě (severní strana od Karlova náměstí). Názvy obchodů jsou vymyšlené.
- `hronov.ts`: 2. čtvrť, náměstí v Hronově (domy západní strany, kašna, divadlo, sloup, škola s věží).
- `orloj.ts`: 3. čtvrť, Horní náměstí v Olomouci (měšťanské domy, divadlo, sloup Nejsvětější Trojice, Arionova kašna, radnice s orlojem). U sloupu a orloje se kamera zvedne (`rise`), příchod šéfa spustí odbíjení (`cue`).
- `physics.ts`: krabice, trosky a skútry přes Rapier. Na výsledek souboje nemají vliv.
- `render.ts`, `fx.ts`: Three.js, stíny, odrazy v kalužích, bloom, kamera, jiskry a prach. Při nízkém počtu snímků se kvalita sama sníží.
- `hud.ts`, `audio.ts`, `main.ts`: ukazatele, zvuk, vstup a obrazovky.

Push do `main` hru sestaví a zveřejní na GitHub Pages.
