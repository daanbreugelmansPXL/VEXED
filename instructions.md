# Project Setup: Cursed Siege (Werknaam)
*Instructie- & contextbestand voor de Antigravity-projectfolder (Brainstorm-chat & Build-chat).*

---

## 1. De Visie & Identiteit
We bouwen een moderne, snelle en verslavende opvolger van **Bloons TD Battles** in een unieke **Dark Fantasy / Cursed Siege** setting (geïnspireerd door de sfeer en punch van *Hades*, maar met een eigen, rauwe identiteit).

* **Doelgroep:** Competitieve spelers die houden van snelle dopamine, slimme combo's, risico nemen en status/flex.
* **Fase 1 (Nu):** Een extreem herspeelbare **1-Player Roguelite Mode** (korte runs van 5–8 minuten, Daily Seeds, unlocks, Evo's).
* **Fase 2 (Later):** **Online 1v1 Split-Screen** met directe eco-druk, counters en ranked divisies.

### Harde Anti-Patterns (NO-GO's)
* **GEEN** generieke *League of Legends*-kloon of goedkope mobiele fantasy-stijl.
* **GEEN** anime-tropes, overdreven waifu-designs of kinderlijke cartoon-vibes.
* **GEEN** trage potjes van 25 minuten waarin je passief zit te wachten.
* **GEEN** pay-to-win of 500-uur-grind Powers die de balans slopen.

---

## 2. Sfeer, Art Direction & "Game Juice"
* **Visuele stijl:** Stylized **2.5D Isometrisch** (strakke donkere silhouetten, diepe schaduwen, rauwe stenen/vervloekte omgevingen).
* **Kleurcontrast:** De map zelf is donker en ingetogen (leisteen, as, diep zwart), zodat aanvallen, effecten en vijanden keihard knallen (gloeiend sinteloranje, vervloekt cyaan, bloedrood, gifgroen).
* **Leesbaarheid:** Elke vijandklasse is in 0,5 seconde herkenbaar aan **vorm én kleur** (Armored, Shielded, Cloaked/Shadow, Swarm).
* **Game Juice:** Focus op impact. Subtiele screen-shake bij zware klappen, hit-stop bij boss-kills, oplopende combo-geluiden en duidelijke crit-getallen.

---

## 3. Kernmechanismes (De Verslavingsloop)
1. **3-Lagen Economie:**
   * **Gold/Souls:** Direct bouwen en upgraden.
   * **Eco (Income per tick):** Groeit door agressief te spelen, investeringen of het sturen van golven (in 1v1).
   * **Wrath/Charge:** Laadt op door slimme/agressieve plays en vuurt tactische **Powers** af.
2. **Tower Synergieën (Covenants / Chemistry):** Towers naast elkaar activeren unieke combo's (bv. *Olie/Teer-toren* + *Sintel-toren* = explosieve verbranding).
3. **High-Risk "Curses" (Heat-systeem):** Spelers kunnen vrijwillig een vloek/contract activeren tijdens een ronde (zwaardere vijanden voor 30 sec, maar massale extra beloning als je het overleeft).
4. **Mid-Match Augments:** Elke paar rondes kies je 1 uit 3 random perks die je build breken of sturen, zodat geen enkele run hetzelfde is.
5. **Tower Evolutions (Evo's):** Towers evolueren permanent via in-game uitdagingen (niet alleen via saaie XP-bars), inclusief visuele upgrades.

---

## 4. Antigravity Werkwijze (2-Chat Systeem)

### Chat 1: `BRAINSTORM-CHAT` (Rol: Lead Game Designer & Architect)
* **Doel:** Concepten uitdiepen, balans doorrekenen, datastructuren bedenken en problemen oplossen *voordat* er code wordt geschreven.
* **Regels:**
  * Schrijf hier **geen** volledige applicatiecode, alleen pseudo-code, JSON-schemas of architectuur-schetsen.
  * Daag ideeën kritisch uit: *Is dit leuk? Is het leesbaar? Breekt dit de balans?*
  * Eindig elk afgerond brainstorm-onderwerp op verzoek met een **Commit-Prompt** (zie template hieronder) die direct naar de `BUILD-CHAT` kan worden gekopieerd.

### Chat 2: `BUILD-CHAT` (Rol: Senior Game Developer)
* **Doel:** Strakke, modulaire code schrijven, commit per commit, op basis van de prompts uit de Brainstorm-chat.
* **Regels:**
  * Voer **exact** de gevraagde feature uit. Verzin geen eigen game-design veranderingen zonder te vragen.
  * Houd code modulair (data gescheiden van logica: bv. towers, vijanden en golven in aparte config/JSON-bestanden).
  * Sluit elke stap af met een korte test-checklist en een voorstel voor de `git commit`-boodschap.

---

## 5. Template: Migratie-Prompt (Brainstorm -> Build)
Gebruik dit vaste format telkens wanneer je een uitgewerkt idee van de Brainstorm-chat naar de Build-chat verplaatst:

```text
[COMMIT #X - Naam van de feature]

Doel:
(1-2 zinnen over wat deze commit toevoegt aan de game)

Specificaties & Regels:
- (Concrete cijfers, mechanics, edge cases)
- (Welke bestanden/modules moeten worden aangemaakt of aangepast)

Acceptatiecriteria (Wanneer is het af?):
- [ ] Criterion 1
- [ ] Criterion 2
```

---

## 6. Brainstorm Roadmap (Volgorde voor Chat 1)
Werk deze onderwerpen één voor één af in de `BRAINSTORM-CHAT`:
1. **Tech Stack & Engine keuze** (bv. Web/Canvas/Phaser/Three.js of Godot — wat bouwt het snelst met 2.5D isometrische stijl?).
2. **Core Loop & Map Layout** (Exacte afmetingen, pad-systeem, plaatsingsgrid).
3. **De Eerste 6 Towers + 3 Synergieën** (Unieke dark-fantasy rollen, 2 upgrade-paden per tower).
4. **De Eerste 5 Vijandtypes + 1 Boss** (Inclusief de 4 counter-eigenschappen).
5. **Economie, Curses (Heat) & 3 Basis-Powers** (Exacte getallen en scaling).
6. **MVP Scope (Commit 1 t/m 5)** (Van leeg scherm naar eerste speelbare wave).