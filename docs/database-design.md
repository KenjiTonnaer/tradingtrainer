# Databaseschema voor de demo

Kenji Tonnaer · Keuzedeel Linux · 8 december 2026

Dit schema beschrijft de MariaDB-tabellen die in #9 zijn aangemaakt. Elke oefenronde heeft een eigen eurosaldo, cryptobezit en ordergeschiedenis. Het bezit staat als één totaal per munt in de database. De rekenregels en voorbeelden verderop beschrijven de geplande orderverwerking in #10 en het opnieuw starten van een ronde in #20.

## Tabellen en koppelingen

```mermaid
erDiagram
    users ||--o{ simulation_sessions : "heeft oefenrondes"
    simulation_sessions ||--o{ holdings : "heeft bezit per munt"
    simulation_sessions ||--o{ orders : "bewaart uitgevoerde orders"
```

De demogebruiker staat in de bestaande Laravel-tabel `users`. De drie demotabellen hebben elk een primaire sleutel (primary key) `id` van het type `BIGINT UNSIGNED`. De verwijzende sleutels (foreign keys) hebben hetzelfde type en zijn verplicht. Alle drie de koppelingen gebruiken `ON DELETE CASCADE`. Bij het verwijderen van een gebruiker verwijdert MariaDB diens oefenrondes en de bijbehorende bezit- en orderregels. In het ontwerp voor het afsluiten van een ronde wordt `closed_at` ingevuld, zodat de geschiedenis bewaard blijft.

### `simulation_sessions`

| Veld                               | Type                        | Gebruik                                                          |
| ---------------------------------- | --------------------------- | ---------------------------------------------------------------- |
| `user_id`                          | `BIGINT UNSIGNED`           | Verwijst naar `users.id`.                                        |
| `starting_balance_eur`             | `DECIMAL(24,2)`             | Het startsaldo van deze ronde.                                   |
| `cash_balance_eur`                 | `DECIMAL(24,2)`             | Het beschikbare virtuele eurosaldo.                              |
| `market_start_at`, `market_end_at` | `DATETIME`                  | Begin en eind van de vaste historische oefendag in UTC.          |
| `closed_at`                        | `DATETIME`, leeg toegestaan | Een ingevuld tijdstip geeft aan dat de oefenronde is afgesloten. |
| `created_at`, `updated_at`         | `DATETIME`                  | Tijdstippen waarop de rij is gemaakt en bijgewerkt.              |

MariaDB gebruikt een index op `user_id` voor de koppeling met `users`.

### `holdings`

| Veld                       | Type              | Gebruik                                                 |
| -------------------------- | ----------------- | ------------------------------------------------------- |
| `simulation_session_id`    | `BIGINT UNSIGNED` | Verwijst naar `simulation_sessions.id`.                 |
| `symbol`                   | `VARCHAR(12)`     | `BTCEUR` of `ETHEUR`, dezelfde paren als in de grafiek. |
| `quantity`                 | `DECIMAL(28,12)`  | Het aantal coins dat nog in bezit is.                   |
| `created_at`, `updated_at` | `DATETIME`        | Tijdstippen waarop de rij is gemaakt en bijgewerkt.     |

De combinatie `simulation_session_id` en `symbol` is uniek. Een munt zonder bezitsrij telt als nul. In het orderontwerp van #10 telt een koop coins bij de bezitsrij op. Een verkoop trekt ze eraf.

### `orders`

| Veld                    | Type              | Gebruik                                                                        |
| ----------------------- | ----------------- | ------------------------------------------------------------------------------ |
| `simulation_session_id` | `BIGINT UNSIGNED` | Verwijst naar `simulation_sessions.id`.                                        |
| `client_order_id`       | `CHAR(36)`        | Ordersleutel waarmee Laravel dezelfde aanvraag bij een herpoging herkent.      |
| `symbol`                | `VARCHAR(12)`     | `BTCEUR` of `ETHEUR`.                                                          |
| `timeframe`             | `VARCHAR(4)`      | `5m`, `30m` of `1h`.                                                           |
| `side`                  | `VARCHAR(4)`      | `buy` of `sell`.                                                               |
| `quantity`              | `DECIMAL(28,12)`  | Het uitgevoerde aantal coins.                                                  |
| `price_eur`             | `DECIMAL(28,12)`  | De slotkoers in euro per coin waarop de order is uitgevoerd.                   |
| `total_eur`             | `DECIMAL(24,2)`   | Het bedrag waarmee het eurosaldo is aangepast.                                 |
| `market_at`             | `DATETIME`        | Het tijdstip waarop de gebruikte candle in de replay sloot, opgeslagen in UTC. |
| `executed_at`           | `DATETIME`        | Het werkelijke tijdstip waarop de order is opgeslagen, ook in UTC.             |

De combinatie `simulation_session_id` en `client_order_id` is uniek. De migratie maakt ook een index op `simulation_session_id`, `executed_at` en `id` voor de geplande lijst met recente orders per oefenronde. Die lijst toont de orders uit de geselecteerde oefenronde en sorteert ze op `executed_at` en daarna op `id`. De toegestane handelsparen, tijdframes en orderrichtingen worden bij het uitvoeren van orders gecontroleerd in #10.

## Eerste oefenronde

De voorinvuller (seeder) maakt in de lokale of testomgeving zo nodig de demogebruiker en één oefenronde aan. Zowel het start- als het beschikbare saldo is **€10.000,00**. Er worden geen bezit- of orderregels toegevoegd. De grafiek en de seeder gebruiken dezelfde periode van 24 uur, van 4 augustus 2024 om 22:00 tot 5 augustus 2024 om 22:00 UTC.

De seeder voert deze stappen uit in één databasetransactie (transaction) en vergrendelt de gebruikersrij voordat hij controleert of er al een ronde bestaat. Een herhaalde seed behoudt zo ook eerder gesloten rondes en hun saldo.

## Ontwerp voor een nieuwe test (#20)

Iedere nieuwe test begint met **€10.000,00 en 0 coins**. De geplande knop **Nieuwe test** sluit de vorige oefenronde af en maakt een nieuwe rij aan voor dezelfde historische periode. De eerste afgeronde candle maakt een order mogelijk. De eerdere oefenronde houdt haar eigen eindsaldo, bezit en uitgevoerde orders.

## Ontwerp voor bedragen en afronding (#10)

1. De invoer is een positief eurobedrag met maximaal twee decimalen. Het eurosaldo en het uitgevoerde orderbedrag worden op centen opgeslagen.
2. Laravel haalt de slotkoers als decimale tekst op uit de bestaande historische koersbron. Bij de order gebruikt Laravel de laatst afgeronde candle van het gekozen paar en tijdframe op het afspeelpunt van die oefenronde. Het afspeelpunt moet binnen de opgeslagen periode vallen. Laravel voert een order uit zodra op dat afspeelpunt een afgeronde candle beschikbaar is.
3. Het aantal coins is het eurobedrag gedeeld door de slotkoers, naar beneden afgerond op maximaal twaalf decimalen. De koers wordt ook met maximaal twaalf decimalen opgeslagen.
4. De eurowaarde is het berekende aantal coins maal de slotkoers. Die waarde wordt afgerond op de dichtstbijzijnde cent, met een halve cent naar boven. Bij een uitkomst van nul coins of nul euro wordt de aanvraag geweigerd. Ordervoorbeeld en uitvoering gebruiken dezelfde rekenregels en dezelfde candle op het bij de order opgegeven afspeelpunt.
5. Bij kopen moet het gevraagde eurobedrag binnen het beschikbare saldo passen. Bij verkopen mag de berekende hoeveelheid het beschikbare bezit niet overschrijden. Het saldo verandert met het uitgevoerde bedrag. Laravel rekent met exacte decimalen (fixed point).

Bij €1,00 en een koers van €60.000,00 is de hoeveelheid na afronding **0,000016666666 BTC**. De eurowaarde daarvan is vóór afronding €0,99999996. Het uitgevoerde bedrag wordt €1,00.

## Rekenvoorbeeld voor een koop en verkoop (#10)

| Stap                |  Slotkoers | Uitgevoerd         | Eurosaldo na de stap | BTC in bezit |
| ------------------- | ---------: | ------------------ | -------------------: | -----------: |
| Nieuwe ronde        |            |                    |           €10.000,00 |            0 |
| Koop voor €120,00   | €60.000,00 | 0,002 BTC gekocht  |            €9.880,00 |        0,002 |
| Verkoop voor €62,00 | €62.000,00 | 0,001 BTC verkocht |            €9.942,00 |        0,001 |
| Volgende ronde      |            |                    |           €10.000,00 |            0 |

Elke order noemt de gekozen oefenronde. Laravel vergrendelt die rij en controleert of de ronde bij de demogebruiker hoort. Een herpoging met dezelfde ordersleutel geeft de eerdere order uit die ronde terug. Voor een nieuwe order controleert Laravel of de ronde open is en of er genoeg saldo of bezit is. Laravel schrijft het nieuwe saldo, het nieuwe bezit en de order samen in één databasetransactie (transaction). Bij een fout wordt de hele wijziging teruggedraaid. Bij **Nieuwe test** vergrendelt Laravel de demogebruiker en de actieve oefenronde. Het sluiten van de oude ronde en het aanmaken van de nieuwe ronde gebeuren in dezelfde transactie.

Na de twee orders geeft herladen €9.942,00, 0,001 BTC en beide orders uit dezelfde oefenronde terug. Bij **Nieuwe test** blijven die waarden op de oude ronde staan. In de nieuwe ronde staan het startsaldo en het lege bezit.

## Bronnen

- [Ticket #7 · Databaseschema voor de demo](https://github.com/KenjiTonnaer/tradingtrainer/issues/7)
- [Pull request #34 · Migraties en demo-seeder](https://github.com/KenjiTonnaer/tradingtrainer/pull/34)
- [MariaDB-controle van de tabeldefinities en seeder](https://github.com/KenjiTonnaer/tradingtrainer/actions/runs/48022406600)
- [Ticket #10 · Virtueel kopen en verkopen](https://github.com/KenjiTonnaer/tradingtrainer/issues/10)
- [Ticket #20 · Dezelfde historische test opnieuw starten](https://github.com/KenjiTonnaer/tradingtrainer/issues/20)
- [MariaDB · DECIMAL](https://mariadb.com/docs/server/reference/data-types/numeric-data-types/decimal)
