WEBOS – MODULAR BUILD 37
=======================

INDÍTÁS
-------
1. A ZIP teljes tartalmát csomagold ki egy normál, írható mappába. Ne közvetlenül a ZIP-ből indítsd.
2. Indítsd a START_WEBOS.bat fájlt. Ez automatikusan kiválasztja a telepített böngészőt (elsőként Edge, majd Chrome, végül Firefox).
3. A program a helyi WEBOS-szolgáltatást indítja a 127.0.0.1:18767 címen, majd teljes képernyős kioszk módban megnyitja a felületet.
4. A START_WEBOS_LOCAL_SERVER.bat indulás előtt ellenőrzi a csomag szükséges fájljait, a Build 37 verziót és a porton futó WEBOS-példány pontos mappaútvonalát.

A böngésző külön WEBOS-profilt használ, ezért a program nem zárja be a már megnyitott Chrome-, Edge- vagy Firefox-ablakokat.

TÁRHELY
-------
A Content mappa a csomagban megtalálható. A program elsőként a C:\WebosContentFolder\Content mappát használja; ha ez nem írható, automatikusan a felhasználói AppData\Local\WEBOS\Content mappára vált. A tényleges tárhelyútvonalat a helyi szolgáltatás státusz-végpontja adja vissza.

BUILD 37 – FŐ VÁLTOZÁSOK
------------------------
- Minden fő WEBOS-alkalmazás teljes böngésző-ablakméretben nyílik meg. Az alkalmazástálca az alkalmazás bezárásáig eltűnik; kicsinyítéskor újra megjelenik.
- Az Event Studio űrlapja szélesebb, nagyobb szövegbeviteli területeket használ. A dátum és az idő egy közös mezőcsoportban jelenik meg; a mappához tartozó dátum változatlanul rögzített.
- Az Event Studio mezői: Dátum + idő, Hely, Esemény, Esemény leírása, Kontakt. Kategória és csoport mező nincs.
- Az MTI JSON-import automatikusan olvassa ki a dátumot, időt, helyet, kategóriát, eseményt és kontaktot. A dátum + idő a konverter első oszlopában is látható.
- Az MTI-sorok rendezése: Közélet előre kerül, az egyéb kategóriák kategória szerint csoportosulnak, kategórián belül pedig dátum és idő szerint növekvő a sorrend.
- A Word-export natív, szerkeszthető Word-táblázat. Fekvő A4-es oldalt használ, automatikusan folytatódik a következő oldalon, ismétli az oszlopfejlécet, és csak oldalszámot tartalmazó láblécet kap. Nem ágyaz be oldalképeket.
- A Word Event Studio-oszlopai: Dátum + idő | Hely | Esemény | Esemény leírása | Kontakt.
- A Word MTI-oszlopai: Dátum + idő | Hely | Kategória | Esemény | Kontakt. MTI-kimenetnél a cím alatt megjelenik a „Forrás: mti.hu” sor.
- A PDF-export megőrzi a WEBOS grafikus oldaltervét, az új dátum + idő mezővel.
- A meglévő esemény- és MTI-JSON-fájlok megmaradnak; a fejlesztés nem törli és nem írja át őket.

FÁJLSTRUKTÚRA
-------------
WEBOS.html                         A webes felület belépési pontja
START_WEBOS.bat                    Ajánlott, automatikus indító
START_WEBOS_*_KIOSK.bat            Böngészőnkénti indítók
START_WEBOS_LOCAL_SERVER.bat       Helyi szerver indítása és ellenőrzése
WEBOS_LOCAL_SERVER.ps1             Helyi HTTP/API szolgáltatás
WEBOS_PREFLIGHT.ps1                Szükséges fájlok automatikus ellenőrzése
assets/html/                       HTML felületek
assets/css/                        Stíluslapok
assets/js/                         Indító és JavaScript modulok
assets/js/runtime/                 Közös futtatómag részei
system/module-manifest.json        Build 37 moduljegyzék
system/runtime-parts.json          Futtatómag betöltési sorrendje
system/content-structure.json      Content struktúra és ikonmetaadatok
Content/                           Kezdő Content mappastruktúra
assets/images/*-export-template.jpg A PDF-export grafikus sablonjai

HIBAELHÁRÍTÁS
-------------
- Ha fájlhiányt jelez, indítsd a WEBOS_PREFLIGHT.ps1 fájlt a START_WEBOS_LOCAL_SERVER.bat használatával; a hiányzó fájl pontos útvonalát kiírja.
- Ha a 18767-es portot egy másik WEBOS-példány használja, zárd be a régi példányt, majd indítsd újra a START_WEBOS.bat fájlt.
- A programot a ZIP teljes kicsomagolása után indítsd, ne a fájlkezelő ZIP-előnézetéből.

Verzió: WEBOS Modular Build 37
