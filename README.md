# Rváč

Vlastní pouliční bojovka do prohlížeče. Vojta jde zatočit s Baronovým gangem ve čtyřech čtvrtích: Nádraží, Přístav, Tržnice a Střechy.

**Hrát:** https://victus-projekty.github.io/rvac/

## Ovládání

- šipky nebo WASD: pohyb
- `J`: úder (třikrát rychle za sebou = hák)
- `K`: kop
- `L` nebo mezerník: skok, ve skoku `K` = skokový kop
- otřeseného protivníka chytíš chůzí proti němu: `J` koleno, `K` hod
- `Esc` pauza, `M` zvuk
- funguje i gamepad a dotykové ovládání na mobilu

## Vývoj

```bash
npm install
npm run dev     # vývojový server
npm run build   # sestavení do dist/
npm run sim     # robot projde všechny čtvrti
```

Postavy, kulisy, zvuky i hudba se kreslí a syntetizují kódem, hra nepoužívá žádné obrázky.
