# Lumo

Een vriendelijke lichtapp in Home Assistant voor lampen en accessoires die via **Zigbee2MQTT** zijn gekoppeld. Lumo voegt een paneel toe aan de zijbalk waarmee je lampen en accessoires toevoegt, kamers bedient, scènes maakt en instelt wat dimmers, knoppen en bewegingssensoren doen. Zonder YAML en zonder de Zigbee2MQTT-interface.

Lumo bouwt op wat Home Assistant al heeft en bewaart zo weinig mogelijk zelf:

| In Lumo | Is in Home Assistant |
|---|---|
| Kamer | Ruimte (area), gegroepeerd per verdieping |
| Lamp | Gewone `light`-entiteit. Alle lampen in een ruimte tellen mee, ook als ze niet via Zigbee zijn gekoppeld |
| Scène | Gewone scène, gemaakt via de scène-editor van Home Assistant en aan de ruimte gekoppeld |
| Kleur kiezen | Het standaard meer-info-venster van Home Assistant (tik op een lamp) |
| Naam van een apparaat | Naam in Zigbee2MQTT, die Home Assistant overneemt |

Alleen wat een accessoire doet (welke knop wat bedient) bewaart Lumo zelf.

## Wat kan het

- **Thuis**: kamers als kaarten in de kleur van het licht, met aan/uit en helderheid per kamer en per lamp.
- **Lamp of accessoire toevoegen**: Lumo zet Zigbee2MQTT in zoekmodus, laat live zien wat er gevonden wordt en vraagt daarna alleen een naam en een kamer. Een lamp kun je laten knipperen om te zien welke het is.
- **Scènes**: kies een sfeer uit de galerij, bekijk hem direct op je lampen en bewaar hem. Of bewaar de huidige lichtstand.
- **Afstandsbedieningen en knoppen**: kies een kamer en Lumo vult een slimme standaard in (aan/uit, dimmen, vasthouden om te dimmen, scènes wisselen). Elke knop is aan te passen. Druk op een knop en hij licht op in de lijst.
- **Bewegingssensoren**: licht aan bij beweging, 's nachts anders, alleen als het donker is, en uit na een aantal minuten.
- **Instellingen**: status van Zigbee2MQTT en alle Zigbee-apparaten hernoemen, verplaatsen of verwijderen.

Mediasync (meekleuren met beeld of muziek) zit er bewust niet in.

## Installeren

Nodig: Home Assistant 2025.6 of nieuwer, de MQTT-integratie en Zigbee2MQTT 2.x met de Home Assistant-koppeling aan.

**Via HACS (aanbevolen)**

1. Open HACS, kies **Aangepaste repository's** en voeg `https://github.com/kekkie/lumo` toe als type **Integratie**.
2. Zoek **Lumo** op en download het.
3. Herstart Home Assistant.

**Handmatig**: kopieer de map `custom_components/lumo` naar `/config/custom_components/lumo` en herstart Home Assistant.

Daarna:

1. Ga naar **Instellingen → Apparaten en diensten → Integratie toevoegen** en kies **Lumo**.
2. Laat het basisonderwerp op `zigbee2mqtt` staan, tenzij je dat in Zigbee2MQTT hebt gewijzigd.

Daarna staat **Lumo** in de zijbalk.

## Goed om te weten

- Heeft een knop of sensor al een automatisering in Home Assistant? Zet die uit voordat je hem in Lumo instelt, anders reageren ze allebei.
- Lumo luistert rechtstreeks naar de knopdrukken op MQTT. De experimentele event-entiteiten van Zigbee2MQTT zijn dus niet nodig.
- Bij een bewegingssensor laat Lumo lampen met rust die al aan stonden, tenzij je anders kiest.
- Accessoires die niet via Zigbee2MQTT lopen (bijvoorbeeld Matter) verschijnen niet onder Accessoires. Hun lampen verschijnen wel in de kamers.
- Alleen beheerders kunnen toevoegen en instellen. Andere gebruikers kunnen lampen en scènes bedienen.

## Ontwikkelen

- **Demo zonder Home Assistant**: start `python3 -m http.server 8765` in deze map en open `http://localhost:8765/dev/index.html`. Voeg `?lang=en` of `?theme=light` toe. In de console simuleert `lumoMock.joinBulb()` een lamp die zich aanmeldt.
- **Tests**: `pip install pytest-homeassistant-custom-component home-assistant-frontend` en daarna `pytest`.

Het paneel is één webcomponent zonder bouwstap (`frontend/lumo-panel.js`), de teksten staan in `frontend/lumo-i18n.js` (Nederlands en Engels).

---

Dit project is geschreven door Claude (AI van Anthropic) in opdracht van de eigenaar van deze repository.
