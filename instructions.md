# Project Instructions: VEXED 2.0
*Werkwijze & richtlijnen voor de Antigravity-projectfolder (Brainstorm-chat & Build-chat).*

---

## 1. Verplichte Context (LEES DIT EERST)
Voordat de `BUILD-CHAT` een nieuwe commit start, **MOET** zij altijd eerst [Project_setup.md](file:///c:/Repos/VEXED/Project_setup.md) volledig lezen en zich strikt houden aan alle daarin vastgelegde keuzes:
* **Esthetiek:** Sony PSP × Opium × Dark Fantasy in 2.5D isometrie. Schuin-gesneden geometrie (`clip-path`), icon-first UI, nul tech/AI-dashboard teksten (`NO` "PROTOCOL // 07", `NO` Home-slogans).
* **Architectuur:** `src/sim/` is 100% pure, deterministische TypeScript (`60 Hz`, `SeededRNG`, nul imports uit `pixi.js`, `react`, `window`, `localStorage`, `AudioContext`).
* **Data-gedreven:** Nieuwe towers en maps worden altijd als modulaire blueprints gedefinieerd, nooit hardcoded in combat/render-loops.
* **Standaardtaal:** Simpel, krachtig Engels (`EN / NL` toggle in Settings), zonder lange uitleg-zinnen ("Show, don't tell").

---

## 2. Antigravity Werkwijze (2-Chat Systeem)

### Chat 1: `BRAINSTORM-CHAT` (Rol: Lead Game Designer & Technical Architect)
* **Doel:** Game design, psychologie, balans, datastructuren en commit-scopes scherp ontwerpen *voordat* er code wordt geschreven.
* **Regels:**
  * Schrijf hier geen volledige applicatiecode, alleen concrete specs, schema's en cijfers.
  * Daag ideeën kritisch uit tegen Bloons-valkuilen en UI-clutter.
  * Lever voor elke afgebakende stap een kant-en-klare **Commit-Prompt** volgens het vaste template hieronder.

### Chat 2: `BUILD-CHAT` (Rol: Senior Game Developer)
* **Doel:** Strakke, modulaire TypeScript/PixiJS/React-code schrijven, commit per commit, exact volgens de Brainstorm-prompt en `Project_setup.md`.
* **Regels:**
  * Voer **exact** de gevraagde feature uit. Verzin geen eigen UI-clutter, slogans of gameplay-regels buiten de spec.
  * Houd data strikt gescheiden van logica (`src/sim/data/`).
  * Draai na iedere wijziging `npm test` en `npm run build` en sluit af met een korte test-checklist en een voorstel voor de `git commit`-boodschap.

---

## 3. Template: Migratie-Prompt (Brainstorm → Build)
```text
[COMMIT #X - Naam van de feature]

Doel:
(1-2 zinnen over wat deze commit toevoegt aan de game)

Verplichte Referentie:
- Lees eerst `Project_setup.md` en houd je strikt aan alle stijl-, naam-, UI- en architectuurregels.

Specificaties & Regels:
- (Concrete cijfers, mechanics, UI-regels, edge cases)
- (Welke bestanden/modules moeten worden aangemaakt of aangepast)

Acceptatiecriteria (Wanneer is het af?):
- [ ] Criterion 1
- [ ] Criterion 2
```

---

## 4. Ontwikkel-Roadmap

### Afgeronde Basis (VEXED v1 + Rebrand-Shell)
- **Commit 1:** Project-opzet, deterministische 60Hz `src/sim/`-kern & 2.5D isometrische arena. *(Afgerond)*
- **Commit 2:** 3-lagen economie, 15-wave spawner, 5 vijandtypes + Boss. *(Afgerond)*
- **Commit 3:** Eerste 6 towers, plaatsing, targeting & basis-combat. *(Afgerond)*
- **Commit 4:** VEXED-status, Chemistry-tethers & basis Vex Powers. *(Afgerond)*
- **Commit 5:** `2-1` crosspath upgrades, ground zones & Hex Contracts. *(Afgerond)*
- **Commit 6:** Game Juice, combo-audio, RunStats & W1–W15 balans-tests. *(Afgerond)*
- **Commit 7:** PSP × Opium Home Screen, Seamless Music Engine, Icon-First HUD & 4-Tower Deck / Armory. *(Afgerond)*

### VEXED 2.0 Milestones (Huidige Fase)
- **Commit 8:** 12 data-gedreven towers (3 per Aspect), 2-laags Aspect Chemistry (Resonance + 6 Catalysts + Global Traits), grote visuele 2.5D upgrades + Tier 3 Aspect-Infusion, nieuw 6-Power loadout-systeem (`Q`/`W`, Lv.1–3), Multi-Counter Camo & Commit-7 UI/Armory polish.
- **Commit 9:** Data-gedreven ASCII Map-Engine (4 unieke basis-maps × Eclipse-variant = 8 arena's), 5 Multi-Counter vijanden (*Splitter, Phalanx, Leech, Phaser, Juggernaut*), Campaign (3-sterren) & Endless Mode + `1v1 DUEL [COMING SOON]`.
- **Commit 10 (Optioneel / Release):** Standalone Windows `.exe` packaging met Tauri v2 + offline save-integratie.
