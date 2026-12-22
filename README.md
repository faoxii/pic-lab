# PIC Lab

**Simulateur 3D du PIC18F452 et des cartes de TP Micro-info (IG2I – Centrale Lille).**
On pose les modules sur la table, on branche les fils et les nappes à la souris, on écrit son programme en C (style XC8 / MPLAB X) et on le voit tourner : afficheurs 7 segments, LCD, clavier, buzzer, oscilloscope…

Pas besoin de la carte ni de MPLAB pour s'entraîner : tout tourne dans le navigateur.

---

## Fonctionnalités

- **Banc 3D interactif** : carte PIC 18F452 et modules des TP (7 segments, LCD 16×2, clavier, boutons, interrupteurs, potentiomètres, buzzer, module I2C, GBF, oscilloscope).
- **Câblage réaliste** : clic sur une broche d'un module puis sur une broche du PIC pour poser un fil ; connecteurs blancs pour les nappes 8 fils. LED d'état sur chaque broche du PIC.
- **Compilateur C intégré** (sous-ensemble de XC8) : `PORTBbits.RB0`, `TRISx`, `__interrupt(high_priority)`, `asm("NOP")`, `int` 16 bits avec débordements, tableaux, pointeurs, `&variable`… Erreurs et avertissements en français avec le numéro de ligne.
- **Émulation du PIC18F452** à 4 MHz (Fcy = 1 MHz) : ports, Timer0/1/2, interruptions INT0/INT1/INT2/RB, ADC 10 bits, PWM (CCP1), I2C maître (MSSP).
- **Module I2C** d'après la carte de TP n° 1 : DS1631 (température), DS1307 (horloge), deux 24LC256, MCP23008 et PCF8574A, micro-switchs d'adresse cliquables, température de la pièce réglable.
- **Oscilloscope Rohde & Schwarz RTB2004**, façade et menus reproduits d'après la notice et des photos : 4 voies, Auto / Norm / Single, déclenchement sur front, largeur ou événement I2C, 8 mesures avec statistiques, curseurs, décodage I2C avec table du bus, persistance, moyennage, Autoset, clavier de saisie, « Revenir », capture d'écran en PNG. Le signal affiché a du bruit, des pics et un écrêtage, et chaque voie se branche avec une sonde (curseur ×1 / ×10) ou par le Module BNC.
- **GBF Agilent 33220A**, façade complète.
- **Entraînement CTP** : timer, PWM (T et Th), lecture d'une trame I2C, et 6 exercices complets (mesure analogique, fréquence ou période, PWM au potentiomètre, compteur et boutons, clavier et buzzer, thermomètre I2C). Tirage au hasard, correcteur automatique qui change les entrées et regarde les sorties, puis correction à lire. Les sujets sont inventés : ce ne sont pas des sujets officiels.
- **CTP blanc** : épreuve de 2 h avec chrono (timer, PWM avec calcul de T et Th, trame I2C, puis un ou deux exercices tirés parmi 9 qui mélangent le tout : ventilateur, alarme, radar de recul, vumètre, servomoteur, minuteur, compte-tours, boîte noire, réveil), aides coupées, note sur 20, correction et historique des notes. Sujets et barème inventés.
- **Leçons des TP** : chaque leçon part d'un squelette de programme, avec le câblage attendu et un bouton « Solution ».
  - Afficheurs 7 segments, boutons, Timer 10 ms, PWM (T et Th)
  - TP1 Chronomètre, TP2 Voltmètre ADC, LCD, clavier, TP3 Serrure codée, TP4 Fréquencemètre, TP5 Musique
  - TP6 I2C : température, horloge, mémoire et LED
- **Banc libre** pour tester ses propres fichiers `.c` (dans MPLAB X, menu PIC Lab).
- **Interface façon MPLAB X 5.35** (c'est là qu'on écrit le code) : projets, assistants New Project et New File, plusieurs fichiers `.c` / `.h`, Build, Make and Program, Debug avec points d'arrêt, pas à pas, Variables (watches), pile d'appels et vues mémoire. Un exemple guidé montre le Debug pas à pas, et les erreurs reprennent la forme de celles de XC8, avec l'explication en français. Reproduction pédagogique, sans lien avec Microchip.
- **Debug** : registres en binaire, variables globales en direct, pause, pas à pas de 1 ms, ralenti jusqu'à ×0,001.

## Câblage par défaut (cartes IG2I)

| Module | Branchement |
|---|---|
| 7 segments | nappe PORTD (RD7 = a … RD0 = point), Dis0 = RB5, Dis1 = RB4, Dis2 = RB3, Dis3 = RB2 |
| LCD | D0…D7 = PORTD, RS = RB5, RW = RB4, E = RB3 |
| Clavier | lignes RA3…RA0, colonnes RE2…RE0 |
| Boutons | BP0 = RB0 (INT0), BP1 = RB1 (INT1) |
| Potentiomètre | POT0 = RA3 (AN3) |
| Buzzer | RC2 (CCP1) |
| Module I2C | SCL = RC3, SDA = RC4 (oscilloscope : voie 1 = SDA, voie 2 = SCL) |

## Lancer le projet

```bash
npm install
npm run dev      # serveur de développement
npm test         # tests du moteur, des leçons, de l'oscilloscope et des exercices
npm run build    # génère dist/index.html (un seul fichier autonome)
```

Le build produit **un unique fichier HTML** (via `vite-plugin-singlefile`) : il peut être hébergé n'importe où (Vercel, GitHub Pages, ou ouvert directement).

## Stack technique

- [Vite](https://vitejs.dev/) + [React](https://react.dev/)
- [three.js](https://threejs.org/) via [React Three Fiber](https://docs.pmnd.rs/react-three-fiber) et [drei](https://github.com/pmndrs/drei) pour la scène 3D
- [CodeMirror 6](https://codemirror.net/) pour l'éditeur, [Zustand](https://github.com/pmndrs/zustand) pour l'état

```
src/
├── engine/        # compilateur C → JS, émulation du PIC18F452, leçons
│   ├── compiler.js
│   ├── machine.js
│   ├── i2c.js      # composants de la carte I2C et décodage des trames
│   ├── ctp.js      # tirage et correction des exercices CTP
│   ├── exos.js     # exercices complets du CTP et correcteur automatique
│   └── lessons.js
├── faces/         # façades des instruments (oscilloscope, GBF)
├── scene/         # scène 3D : cartes, fils, nappes, caméra
├── ui/            # panneau latéral, éditeur, mémo
├── scope.js       # acquisition et mesures de l'oscilloscope
├── layout.js      # position des cartes et des broches
└── state.js       # état global et pilotage de la simulation
```

## Limites

- Pas de `struct` ni de `goto` ; UART, EEPROM interne et chien de garde non simulés.
- La durée des boucles de temporisation est approximative (à vérifier à l'oscilloscope sur la vraie carte). Les timers, le PWM et l'horloge SCL suivent les formules de la notice.
- Module I2C : le LCD Grove et l'écran OLED de la carte ne sont pas simulés, et les adresses sont celles de la carte n° 1.
- Oscilloscope : FFT, Math, Zoom, Search, Historique, Références, Annotation, Gen et Logic ne sont pas simulés (un message le dit). Le bruit et les pics sont un modèle réglé à l'œil sur des photos, pas une mesure. Certains noms de menus en français sont traduits de la notice anglaise.
- Erreurs façon XC8 : textes écrits d'après Clang et la documentation, pas copiés du vrai compilateur ; la colonne est parfois approximative et une erreur de syntaxe arrête la liste.
- Interface façon MPLAB X : pas de vrai `.hex`, donc Program Memory reste vide, la taille du programme n'est pas calculée, l'adresse du compteur de programme est remplacée par la ligne de C et les adresses des variables sont indicatives. Les entrées de menu grisées en permanence ne sont pas simulées.
- Ce n'est pas le vrai compilateur XC8 : un programme qui marche ici doit encore être compilé et testé sur MPLAB X.

## Auteur

Mathis Bourguignon — IG2I, Centrale Lille

Inspiré des sites d'apprentissage interactifs de [Dilum Sanjaya](https://x.com/DilumSanjaya).
