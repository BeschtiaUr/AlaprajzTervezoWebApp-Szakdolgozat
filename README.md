# Alaprajz Tervező Webalkalmazás

Böngészőben futó 2D és 3D alaprajz-tervező webalkalmazás szakdolgozathoz. Az alkalmazás külső build-eszköz nélkül, moduláris JavaScript- és CSS-fájlokkal, HTML5 Canvas, Three.js és Firebase (Authentication + Firestore) alapokon működik.

## Főbb funkciók

### 2D alaprajz-szerkesztő
- Falak rajzolása, áthelyezése és végponti nyilakkal (`↔`) történő hossznyújtása csomópont-, tengely- és X/Y igazítási segédvonalakkal, élő hosszkijelzéssel, opcionális 90°-os kényszerítéssel.
- Ablakok és 4 irányba forgatható ajtók elhelyezése falakra, numerikus tulajdonságszerkesztéssel (`cm` vagy `px` mértékegységben).
- Csoportos kijelölés (`Shift` + kattintás vagy kerethúzás) több fal, bútor és padlóelem együttes mozgatásához/törléséhez, valamint falak két oldalának (A és B oldal) külön színezése és textúrázása (vakolat, tégla, beton, fa, csempe, tapéta).
- Bekapcsolható építészeti fal-méretvonalak és külső összméretek (`Méretezés: Be / Ki`).
- **Padló nézet**: külön 2D nézet, amely megmutatja a szint aktuális, tényleges födémterületét, és lehetővé teszi padlórészek hozzáadását (`+`) vagy kivágását (`−`, pl. lépcsőházhoz) a szint falainak megtartásával.
- Háttérkép (tervrajz) feltöltése és áttetszőségének állítása, valamint alsó szint halvány áttűnése (ghost underlay) és saroktapadás felsőbb emeletek rajzolásához.
- 20 lépéses visszavonás és ismétlés (`Ctrl+Z` / `Ctrl+Y`), elem duplikálás (`Ctrl+D`), gyors felhőmentés (`Ctrl+S`), pan/zoom és nézet-középre igazítás (`Home` / `Ctrl+0`), sötét/világos téma, reszponzív felület (laptop, tablet, mobil töréspontokkal).

### Bútorok, lépcsők, padlóminták és kültér
- Hat kategória (`3×2` rács, alcsoportokkal): **Nappali**, **Konyha**, **Háló**, **Fürdő**, **Egyéb**, **Kültér**.
- **Színezhető és textúrázható 3D bútorok**: minden lerakott bútorhoz, lépcsőhöz és kerti objektumhoz egyedi szín és anyagtextúra (szövet, fa, bőr, szálcsiszolt fém, márvány, matt festett) állítható a jobb oldali tulajdonságpanelen.
- Kandalló, konyhapultra illeszthető mosogató és főzőlap, könyvespolc, szőnyeg, kerti elemek (lombos fa, fenyő, bokor, hinta, homokozó, pad, grill), valamint a falhoz hasonlóan láncolva húzható, 90°-os és csomópont-tapadással rendelkező **kerítés**.
- **Szabadon törhető parametrikus lépcső**: tetszőleges helyen és szögben (`-180°` – `+180°`) beszúrható törések, szakaszonként külön szerkeszthető hossz és szélesség, automatikus pihenőlapokkal.
- **Padló- és kültéri talajzónák**: egérhúzással kijelölhető burkolati területek (parketta, halszálka, járólap, sakktábla, márvány, beton, illetve kültéren fű, föld, kavics, homok, térkő, kerti tó). A program zárt falak alapján ellenőrzi, hogy belső padló csak falakon belülre, kültéri talaj pedig csak falakon kívülre kerülhessen.

### 3D nézet és belső séta
- Három nézetmód: **2D tervrajz**, **Osztott (2D/3D)** állítható elválasztóval, és **3D nézet**.
- Valódi zárt falpoligonokból generált 3D födémek (L/U-alakú emeleteken sem lóg ki felesleges lap), automatikus lépcsőnyílásokkal, manuális padló-hozzáadással (`+`) és kivágással (`−`), valamint árnyékvető plafonnal.
- **Külső (orbit) nézet** és **Belső séta (FPS)** mód `WASD` / nyílbillentyűs mozgással, falütközéssel és lépcsőkön történő folyamatos szintváltással.
- Procedurálisan generált 3D fal-, padló- és bútortextúrák.

### Főmenü, állapotkezelés, felhőmentés és közös szerkesztés
- **Egyirányú állapotkezelés**: központi `AppStore` (`dispatch` / `subscribe` / `notify`) csatornákkal a 2D vászon, a 3D színtér, a UI-elemek és a helyi mentés összehangolt frissítésére.
- Felhasználói fiókkezelés (regisztráció, bejelentkezés), tervek mentése és betöltése Firestore-ból, automatikus helyi cache és időzített felhőmentés üres-vászon felülírás elleni védelemmel, sablonok, valamint 30 napos lomtár.
- **Valós idejű közös szerkesztés (lobbi)**: meghívó link/kód, elemenkénti szerveroldali zárolás konfliktuskezeléssel, élő munkatárs-kurzorok a 2D vásznon.
- **Ismerősök és megosztás**: ismerősök felvétele e-mail cím alapján, tervek megosztása és megnyitása a „Közös munkák” fülről.

### Exportálás
- **Nagy felbontású (3× HiDPI) PNG** képmentés (aktuális 2D, Osztott 2D/3D vagy 3D nézetből).
- **Nagy felbontású, veszteségmentes PDF** mentés (`jsPDF`, PNG-beágyazással).
- **DXF** (AutoCAD R12, `AC1009`) mérnöki CAD export külön rétegekkel (`FALAK`, `FAL_TENGELY`, `ABLAKOK`, `AJTOK`, `BUTOROK`, `FELIRATOK`).

## Technológiai stack

- **Frontend**: HTML5, CSS3, Vanilla JavaScript (ES6+)
- **2D grafika**: HTML5 Canvas 2D API
- **3D grafika**: Three.js (`r128`) + OrbitControls
- **Backend / adatbázis**: Firebase Authentication, Cloud Firestore
- **Export**: jsPDF (`2.5.1`), saját R12 DXF generátor

## Projekt felépítése

```text
.
├── index.html                  # Alkalmazás belépési pontja és nézetek szerkezete
├── firebase.json               # Firebase projekt konfiguráció
├── firestore.rules             # Firestore jogosultsági szabályok
├── css/
│   ├── base.css                # Alap reset, színpaletta, tipográfia
│   ├── auth.css                # Bejelentkező és regisztrációs felület
│   ├── dashboard.css           # Főmenü és tervkártyák
│   ├── settings.css            # Sablonok, súgó és beállítások nézet
│   ├── editor-sidebar.css      # Bal oldali eszköztár és szintkezelés
│   ├── editor-workspace.css    # Központi 2D/3D munkaterület, felső sáv, séta HUD
│   ├── editor-panels.css       # Jobb oldali katalógus, tulajdonság- és lépcsőszerkesztő
│   ├── collab.css              # Lobbi modál, szinkron jelzők és értesítések
│   ├── social.css              # Ismerősök, közös munkák és megosztás modál
│   ├── theme.css               # Helyi mentés sáv és sötét téma
│   └── responsive.css          # Reszponzív médiakérdések (laptop, tablet, mobil)
└── js/
    ├── core/
    │   ├── state.js            # AppStore állapottér (dispatch/subscribe), katalógusok, helyi cache
    │   ├── helpers.js          # Csomópont-kezelés, fal-fogantyúk, tapadás, undo, szintváltás
    │   ├── room-enclosure.js   # Zárt helyiségek planáris felismerése és 2D/3D födém-poligon motor
    │   └── stair-geometry.js   # Parametrikus lépcső geometria és konvex burok
    ├── auth/
    │   ├── firebase-auth.js    # Firebase init, bejelentkezés, képernyőváltás, sablonok
    │   ├── dashboard-plans.js  # Tervlista, lomtár, SVG előnézet, sablonok renderelése
    │   └── dashboard-storage.js# Beállítások és tervek felhőmentése / betöltése
    ├── collab/
    │   ├── realtime-core.js    # Lobbi állapot, nézetvédelem, azonosító segédek
    │   ├── realtime-normalize.js # Szintadatok normalizálása és pillanatképek
    │   ├── realtime-locks.js   # Elemenkénti zárolás és ütközéskezelés
    │   ├── realtime-ops.js     # Szerveroldali műveletek alkalmazása
    │   ├── realtime-commit.js  # Tranzakciós szinkron sor és szerkesztői hívások
    │   ├── realtime-cursors.js # Távoli kurzorok és bejövő szintadatok feldolgozása
    │   ├── realtime-session.js # Lobbi létrehozás és csatlakozás
    │   ├── realtime-subscriptions.js # Firestore figyelők, heartbeat, kilépés
    │   └── realtime-ui.js      # Lobbi modál, hálózati események, UI frissítés
    ├── social/
    │   ├── social-core.js      # Jelenlét és ismerős-kapcsolatok kezelése
    │   ├── social-modal.js     # Tervmegosztás modál és közös terv megnyitása
    │   └── social-ui.js        # Ismerősök és közös munkák felület renderelése
    ├── canvas2d/
    │   ├── draw-architecture.js# 2D rács, ablak és ajtó rajzolás
    │   ├── draw-furniture.js   # Beltéri bútorok és lépcsők 2D szimbólumai
    │   ├── draw-outdoor.js     # Padlózónák és kültéri elemek 2D rajzolása
    │   ├── draw-ground-patterns.js # 2D padló- és talajminták, háttérkép
    │   ├── draw-overlays.js    # Zárjelzők, távoli kurzorok, tapadás, alsó szint áttűnés
    │   ├── draw-dimensions.js  # Építészeti fal-méretvonalak és külső összméretek
    │   └── draw-main.js        # Fő 2D kirajzolási ciklus
    ├── export/
    │   ├── dxf-primitives.js   # R12 DXF entitás-írók, header/tables összeállítás, letöltés
    │   ├── dxf-architecture.js # Falak, ablakok és ajtók DXF exportja
    │   └── dxf-furniture.js    # Bútorok, lépcsők és kültéri elemek DXF exportja
    ├── view3d/
    │   ├── viewer-core.js      # Three.js inicializálás, világítás, anyagkönyvtár, kamera
    │   ├── viewer-textures.js  # Procedurális fal-, padló- és bútortextúra generátor
    │   ├── walk-collision.js   # Belső séta ütközésvizsgálat és lépcső-navigáció
    │   ├── walk-controls.js    # FPS kamera vezérlés és módváltás
    │   ├── viewer-architecture.js # 3D falak, ablak- és ajtónyílások
    │   ├── furniture-stairs.js # 3D parametrikus lépcső generálás
    │   ├── furniture-living-kitchen.js # 3D nappali és konyhai bútorok
    │   ├── viewer-furniture-outdoor.js # 3D padlózónák és kerti objektumok
    │   ├── furniture-indoor.js # 3D bútor belépési pont, háló/fürdő/iroda modellek
    │   └── viewer-scene.js     # 3D színtér újraépítés, födémkivágások, animációs ciklus
    └── editor/
        ├── editor-view.js      # 2D/Osztott/3D nézetváltás, eszköztár, katalógus
        ├── selection-manager.js# Elemek kijelölése és tulajdonság-panel frissítése
        ├── wall-door-properties.js # Fal-, ablak- és ajtó-tulajdonságok szerkesztése
        ├── furniture-properties.js # Bútorok, padlózónák és szint-beállítások
        ├── stair-editor.js     # Lépcsőszakasz- és törésszerkesztő panel
        ├── canvas-mouse-down.js# 2D vászon kattintás és zóna-húzás indítása
        ├── canvas-mouse-move.js# Egérmozgás, találatvizsgálat és elemek mozgatása
        ├── canvas-mouse-up.js  # Húzás lezárása, megszakítás, görgős zoom/forgatás
        └── editor-controls.js  # Gyorsbillentyűk, oldalsáv gombok, export indítás
```

## Futtatás

Az alkalmazás nem igényel csomagtelepítést vagy fordítást. Helyi webszerverről célszerű megnyitni (pl. VS Code Live Server vagy `npx serve`):

```bash
npx serve .
```

### Firestore szabályok telepítése
A felhőmentéshez, lobbihoz és ismerős-funkciókhoz tartozó szabályok a `firestore.rules` fájlban találhatók:

```bash
npx firebase-tools deploy --only firestore:rules
```

## Alapvető vezérlés

| Művelet | Irányítás |
| --- | --- |
| Elem kijelölése / rajzolása | Bal egérgomb |
| Több fal kijelölése | `Shift` + kattintás vagy kerethúzás |
| Padló / kültéri talaj kijelölése | Bal egérgomb lenyomva + széthúzás |
| Rajzvászon mozgatása (2D) | Középső egérgomb + húzás |
| Zoom (2D / 3D) | Egérgörgő |
| Bútor forgatása / ajtó nyitásirány | `R` billentyű (vagy görgő a bútor fölött) |
| Visszavonás | `Ctrl + Z` |
| Kijelölt elem törlése | `Delete` / `Backspace` |
| Belső séta mozgás (3D) | `W A S D` / nyilak (`Shift`: futás), kattintás a nézetbe a körbenézéshez |
