# TradingTrainer

TradingTrainer is een lokaal oefenproject voor virtuele cryptohandel. Je bekijkt BTC/EUR en ETH/EUR, speelt een historische marktdag af en koopt of verkoopt met oefengeld. De koersgegevens komen van Binance Spot. De oefenorders worden opgeslagen in MariaDB.

## Benodigdheden

- Windows met [Laravel Herd](https://herd.laravel.com/windows) en PHP 8.5.
- Git, Composer 2 en Node.js 22 met npm.
- Een draaiende MariaDB-server en een gebruiker met toegang tot de demodatabase.
- Internettoegang voor de koersgegevens van Binance Spot.

## De demo lokaal klaarzetten

1. Open PowerShell. Kloon het project naar de standaardmap van Herd en installeer de PHP-pakketten.

    ```powershell
    Set-Location "$env:USERPROFILE\Herd"
    git clone https://github.com/KenjiTonnaer/tradingtrainer.git
    Set-Location tradingtrainer
    Copy-Item .env.example .env
    composer install
    php artisan key:generate
    ```

2. Maak bij een eerste installatie een lege MariaDB-database aan. Voer dit uit in je MariaDB-client.

    ```sql
    CREATE DATABASE IF NOT EXISTS tradingtrainer
        CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    ```

    Pas in `.env` de onderstaande regels aan. Gebruik de gebruikersnaam en het wachtwoord van je lokale MariaDB-server. Pas de poort aan als je installatie een andere poort gebruikt.

    ```dotenv
    APP_NAME=TradingTrainer
    APP_ENV=local
    APP_URL=http://tradingtrainer.test
    DB_CONNECTION=mariadb
    DB_HOST=127.0.0.1
    DB_PORT=3306
    DB_DATABASE=tradingtrainer
    DB_USERNAME=je_mariadb_gebruiker
    DB_PASSWORD=je_mariadb_wachtwoord
    ```

3. Maak de tabellen en de eerste oefenronde aan. Installeer daarna de JavaScript-pakketten en maak de productieversie van de interface (build).

    ```powershell
    php artisan migrate
    php artisan db:seed --class=TradingDemoSeeder
    npm ci
    npm run build
    ```

4. Open [tradingtrainer.test](http://tradingtrainer.test) terwijl Herd draait. Controleer in Herd onder **Sites** of het domein naar de map van deze checkout wijst. Klik op **Start de lokale demo**. De eerste oefenronde begint met € 10.000,00 en nul coins. Als je al een oefenronde hebt, start je via **Historische data → Nieuwe test** opnieuw met dat saldo. De orders van eerdere rondes blijven bewaard.

Geeft de site een databasefout met code `2002`? Controleer of MariaDB draait en of `DB_HOST` en `DB_PORT` in `.env` naar die server wijzen.

## De demo doorlopen

1. Open **Handelen**. Wissel tussen BTC/EUR en ETH/EUR. Kijk of de grafiek, laatste koers en het tijdstip meewisselen. Probeer een ander tijdframe, **Candles** en **Lijn**, en de zoomknoppen.
2. Open **Historische data** en zet de grafiek op BTC/EUR en **1 uur**. Klik op **Start simulatie**. Pauzeer zodra een candle is afgerond. Probeer **Hervatten** en de afspeelsnelheden **1×** en **5×**. Pauzeer bij een latere candle om een order te plaatsen.
3. Vul onder **Virtuele order** € 120,00 in en koop BTC. Controleer het saldo, het bezit en **Recente orders**. Kies vervolgens **Verkopen**, vul € 62,00 in en verkoop. Bij een verse ronde staat het saldo na beide orders op € 9.942,00.
4. Herlaad de pagina. Controleer of het saldo, het cryptobezit en beide orders opnieuw worden getoond. Gebruik voor een volgende demonstratie **Nieuwe test**.
