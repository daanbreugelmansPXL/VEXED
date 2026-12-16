# VEXED 2.0 — Master Game & Architecture Spec

## 1. Game Identity & Philosophy
- **Titel:** **VEXED**
- **Kernfilosofie:** Geen Bloons-kloon met nieuwe graphics, maar **verder rennen waar Bloons gestopt is**:
  1. **Echte Tower-interactie (2-Laags Aspect Chemistry):** Positie op het bord is een echte puzzel dankzij elementaire *Catalysts*, *Resonance* en globale *Aspect Traits*.
  2. **Multi-Counter Ecologie:** Geen frustrerende 1-op-1 counter-checklists (zoals "Cloaked = verplicht 1 specifieke tower"). Elke dreiging heeft meerdere oplossingen over verschillende decks heen.
  3. **Visuele Transformaties:** Upgrades en *Tier 3 Aspect-Infusions* veranderen zichtbaar het 2.5D tower-silhouet, de projectielen en de vijand-effecten.
  4. **Geen Clutter / Geen Krukken:** Geen mid-run 1-uit-3 Boon-popups en geen Hex Contracts in het basisspel; de kernloop staat volledig op zichzelf.
- **Stijl & Esthetiek:** **Sony PSP × Opium × Dark Fantasy** in stylized **2.5D Isometrisch** (scherpe schuin-gesneden geometrie via `clip-path`, matzwart/obsidiaan, chroom-zilver randen, hoog contrast, nul AI-dashboard/tech-tekst, nul anime-tropes, nul middeleeuwse krullen).
- **Taal & UX ("Show, Don't Tell"):** Standaard simpel, krachtig Engels (`EN / NL` toggle in Settings). Korte namen (1–2 woorden), iconen (`DAMAGE`, `SPEED`, `RANGE`) en direct zichtbaar effect op het bord.

---

## 2. Kleurenpalet & Audio
- **Background & Arena:** Diep matzwart & obsidiaan leisteen (`#07080C` / `#10121A` / `#1A1E29`), chroom-zilver randen (`#C8D0E0` / `rgba(220,230,245,0.22)`).
- **De 4 Aspect-Kleuren:**
  - **ASH (`#FF6B1A`):** Vuur, Explosies, Burn, Armor Shred.
  - **MIRE (`#00D4B4`):** Teer, IJs, Slow, Grondcontrole.
  - **BONE (`#E61938`):** Staal, Pierce, Bleed, Execute.
  - **VOID (`#A855F7`):** Rift, Chain Lightning, True Sight, Vex-spread.
- **Economie & Status:** Antiek goud (`#E0A96D`) voor Cash & Eco; Bloedrood (`#FF3B30`) voor HP & Gevaar; Cyaan (`#00F5D4`) voor Shields & Active Links.
- **Audio & Soundtrack:**
  - Sample-accurate seamless looping `MusicPlayer` (`public/music/menu.mp3` en `battle.mp3`) in dreamy dark-synth / jungle-breaks / distorted lange-808 stijl, met procedurele Web Audio fallback.
  - Ritmische combo-synth (`ComboAudio`) die in toonhoogte oploopt tijdens snelle kills.

---

## 3. Technische Architectuur (Strikte Regels)
- **Stack:** TypeScript (`strict: true`) + Vite + PixiJS v8 + React 19 (CSS Modules) + Vitest.
- **Sim/Render Scheiding:** `src/sim/` bevat **0 imports** uit `pixi.js`, `react`, `window`, `localStorage`, `AudioContext` of DOM, en gebruikt **nooit** `Math.random()` of `Date.now()`. Alles draait deterministisch op `60 Hz` via `SeededRNG`.
- **Data-gedreven Schaalbaarheid ("Pixels & Matrix"):** Towers (`TowerBlueprint`) en Maps (`MapBlueprint` via ASCII-grid + regels) zijn puur data-gedreven zodat uitbreiden (12 → 50 towers, 8 → 50 maps) slechts nieuwe data-blokken vereist zonder engine-rewrites.
- **Desktop/Offline Ready:** Volledig lokaal speelbaar zonder server, klaar voor later packaging als standalone `.exe` (via Tauri) en toekomstige `1v1 DUEL` (`boards: BoardState[]`).

---

## 4. Home Screen, Armory & UI-Regels
- **Home Screen:** Strak `VEXED`-embleem boven de live geanimeerde 2.5D arena met exact **3 hoofdknoppen**: **`PLAY`**, **`ARMORY`** (met zichtbare Souls-teller) en **`SETTINGS`**. **GEEN** tech-subtitles zoals `"SANCTUM PROTOCOL"` of slogans.
- **Armory (`TOWERS` | `POWERS`):**
  - **4-Tower Deck:** Speler stelt een deck van max `4` towers samen (start met `2` towers & `2` slots; Wave 5 → Slot 3; Wave 10 → Slot 4).
  - **Watch-Only Showcase:** Gelockte towers tonen een automatische, **niet-speelbare** live loop op een kort baantje met een *bewegende* dummy zodat Slow/Burn/Pierce/Chain direct zichtbaar zijn (geen gratis Echo-slot of speelbare sandbox).
  - **2-Power Loadout:** Kies 2 actieve Powers (`Q` & `W`) uit 6 unlockbare & upgradebare Powers (Lv.1 → Lv.3).
- **In-Game HUD (Icon-First, Nul Overlap):**
  - Linksboven: HP-hart, Cash-munt met Eco-ring, Vex-orb.
  - Rechtsboven: Wave-indicator + compacte icon-knoppen (`Next Wave [N]`, `1x/2x`, `Pause [Space]`, `Audio [M]`, `Menu`).
  - Onderaan: De 4 actieve Deck-kaarten + 2 Power-orbs (`Q`, `W`) + `Soul Tithe [T]`.
  - **GEEN** 3-wave preview-tekst, **GEEN** debug-coördinaten en **GEEN** Hex Contracts in het standaard spel.

---

## 5. Core Gameplay Loop, 12 Towers, Chemistry & Powers
- **3-Lagen Economie:** `Cash` (bouwen/upgraden, 75% sell refund), `Eco` (elke 6.0s; actieve *Soul Tithe [T]* geeft +12 Eco + spawnt 3 snelle Tithe Wisps), en `Vex` (0–100 voor actieve Powers).
- **VEXED-Status:** Elke directe tower-hit plakt een `3.0s` Mark van zijn `TowerTypeId`. Bij `>= 2` verschillende Marks wordt de vijand **VEXED (`4.0s`)**: `+30%` crit-schade en bij dood een paarse **Death Cascade** (`15% Max HP` pure AoE, spreidt naar max 3 buren, max 2 hops).
- **De 12 Towers (3 per Aspect):**
  - **ASH:** `Ember Tower` *(id: `CINDER_SPIRE`, Starter)* · `Magma Mortar` *(`MAGMA_MORTAR`)* · `Flame Ring` *(`FLAME_RING`)*
  - **MIRE:** `Tar Pit` *(id: `TAR_CENSER`, Starter)* · `Frost Spike` *(`FROST_SPIKE`)* · `Gravity Well` *(`GRAVITY_WELL`)*
  - **BONE:** `Bolt Rail` *(id: `SHARD_RAIL`)* · `Reaper Blade` *(id: `BONE_REAPER`)* · `Spike Trap` *(`SPIKE_TRAP`)*
  - **VOID:** `Arc Spire` *(id: `HEX_CONDUIT`)* · `Prism Eye` *(`LANTERN_WARD`)* · `Rift Cannon` *(`RIFT_CANNON`)*
- **2-Laags Aspect Chemistry (Grid `<= 1.5`t + Global Traits):**
  1. **Resonance (Zelfde Aspect naast elkaar):** Versterkt elkaar (`+15%` attack speed + gedeelde effecten).
  2. **6 Universele Element-Catalysts (Verschillende Aspecten naast elkaar):**
     - `ASH + MIRE` → **Hellfire** (explosieve olie-verbranding)
     - `ASH + VOID` → **Meltdown** (smelt Armor & Shield tegelijk)
     - `ASH + BONE` → **Cauterize** (crits laten bloed-explosies achter)
     - `VOID + MIRE` → **Gravity Pull** (trekt vijanden terug langs het pad)
     - `VOID + BONE` → **Soul Reap** (Vexed-kills droppen bonus Cash & extra Vex)
     - `MIRE + BONE` → **Shatter** (vertraagde vijanden nemen `+45%` crit/execute-schade)
  3. **Global Aspect Traits (`2` / `3` unieke towers van hetzelfde Aspect op het bord):** Activeren een bordbrede covenant-bonus.
- **Upgrades (`2-1` Crosspathing) + Tier 3 Aspect-Infusion:**
  - Pad A (`0..2`) en Pad B (`0..2`) met duidelijke visuele 2.5D model- en projectiel-transformaties.
  - Vanaf Tier 2 op een pad kiest de speler de **Tier 3 Aspect-Infusion**: `[PURE]` óf de Aspect-infusie van een aangrenzende buur (`+ASH` Explosie/Burn, `+MIRE` Heavy Slow/Poel, `+VOID` Pure Pierce/Vex-spread, `+BONE` Execute/Bloed-splinters).
- **6 Powers (Lv.1–3, equip 2 op `Q`/`W`):** `Overdrive` *(Starter)*, `Shockwave` *(Starter — duwt terug + onthult Shadows)*, `Void Blast`, `Soul Surge`, `Meteor`, `Time Freeze`.
- **Multi-Counter Camo:** Cloaked vijanden worden onthuld door True Sight (`Prism Eye`), door grondzones/traps/splashes (`2.5s` reveal), door specifieke upgrades, én door `Shockwave`.
- **Maps (Commit 9):** 4 unieke basis-maps × 2 vaste states (Standard + Eclipse) = 8 overzichtelijke tactische arena's (geen chaotische live map-veranderingen midden in een wave), Campaign (3-sterren) + Endless Mode + `1v1 DUEL (COMING SOON)`.
