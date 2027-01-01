import type { TextLanguage } from './i18n/languages.ts';
import { compareVersions } from './utils/version.ts';

export { compareVersions };

/**
 * News shown to the admin in the "What's new" window the first time they sign in after an update.
 * Add a new entry at the top for each minor version; **text** is shown in bold and *text* in italics.
 * The version is the one in package.json. A patch release (1.5.1, 1.5.2 …) with news gets its own item in
 * `updates` of its x.y.0 entry, never new lines in the entry's own `items`: the window shows what is newer
 * than the version the admin last saw, so lines added to an entry they have seen would never be shown.
 */
export interface ChangelogSection {
  version: string;
  /** Release date, YYYY-MM-DD. */
  date: string;
  /** English, and the other languages it has been written in. Others are shown the English items. */
  items: { en: string[] } & Partial<Record<TextLanguage, string[]>>;
}

export interface ChangelogEntry extends ChangelogSection {
  /** Patch releases of this x.y series, oldest first. */
  updates?: ChangelogSection[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '2.3.0',
    date: '2027-01-01',
    items: {
      no: [
        '**Asiatiske titler:** Under **Legg til ønske** velger du om listene skal ta med eller utelukke asiatiske titler. *Utelukk* beholder dem som også er godt kjent i Vesten. Hver bruker velger første gang, og valget huskes i nettleseren.',
        '**IMDb på omslagene:** Med en OMDb-nøkkel under **Admin → Integrasjoner** viser omslagene under **Legg til ønske** karakteren fra IMDb sammen med den fra TMDB. Karakterene lagres, så dagsgrensen for en gratis nøkkel holder lenger.',
        '**Guiderr for Windows:** En installasjonsfil setter opp Guiderr som en tjeneste i bakgrunnen på Windows 10 og 11, uten Docker. Den ligger ved utgivelsen på GitHub.',
      ],
      sv: [
        '**Asiatiska titlar:** Under **Lägg till önskemål** väljer du om listorna ska ta med eller utesluta asiatiska titlar. *Uteslut* behåller dem som också är välkända i väst. Varje användare väljer första gången, och valet sparas i webbläsaren.',
        '**IMDb på omslagen:** Med en OMDb-nyckel under **Admin → Integrationer** visar omslagen under **Lägg till önskemål** betyget från IMDb tillsammans med det från TMDB. Betygen sparas, så att dagsgränsen för en gratis nyckel räcker längre.',
        '**Guiderr för Windows:** En installationsfil sätter upp Guiderr som en tjänst i bakgrunden på Windows 10 och 11, utan Docker. Den finns i utgåvan på GitHub.',
      ],
      da: [
        '**Asiatiske titler:** Under **Tilføj ønske** vælger du, om listerne skal medtage eller udelukke asiatiske titler. *Udeluk* beholder dem, der også er velkendte i Vesten. Hver bruger vælger første gang, og valget huskes i browseren.',
        '**IMDb på plakaterne:** Med en OMDb-nøgle under **Admin → Integrationer** viser plakaterne under **Tilføj ønske** karakteren fra IMDb sammen med den fra TMDB. Karaktererne gemmes, så dagsgrænsen for en gratis nøgle rækker længere.',
        '**Guiderr til Windows:** En installationsfil sætter Guiderr op som en tjeneste i baggrunden på Windows 10 og 11, uden Docker. Den ligger ved udgivelsen på GitHub.',
      ],
      fi: [
        '**Aasialaiset nimikkeet:** Kohdassa **Lisää toive** valitset, näytetäänkö vai piilotetaanko listoilla aasialaiset nimikkeet. *Piilota* säilyttää ne, jotka tunnetaan hyvin myös lännessä. Jokainen käyttäjä valitsee ensimmäisellä kerralla, ja valinta muistetaan selaimessa.',
        '**IMDb julisteissa:** Kun OMDb-avain on lisätty kohdassa **Admin → Integraatiot**, **Lisää toive** -sivun julisteet näyttävät IMDb-arvosanan TMDB:n arvosanan kanssa. Arvosanat tallennetaan, joten ilmaisen avaimen päiväraja riittää pidempään.',
        '**Guiderr Windowsille:** Asennustiedosto asentaa Guiderrin taustalla toimivaksi palveluksi Windows 10:ssä ja 11:ssä ilman Dockeria. Se löytyy GitHubin julkaisusta.',
      ],
      en: [
        '**Asian titles:** Under **Add a wish** you choose whether the lists include or exclude Asian titles. *Exclude* keeps those that are also well known in the West. Each user chooses the first time, and the choice is remembered in the browser.',
        '**IMDb on the posters:** With an OMDb key under **Admin → Integrations**, the posters under **Add a wish** show the rating from IMDb together with the one from TMDB. The ratings are saved, so the daily limit of a free key goes further.',
        '**Guiderr for Windows:** An installer sets up Guiderr as a service in the background on Windows 10 and 11, without Docker. It is attached to the release on GitHub.',
      ],
      de: [
        '**Asiatische Titel:** Unter **Wunsch hinzufügen** wählst du, ob die Listen asiatische Titel einbeziehen oder ausschließen. *Ausschließen* behält die, die auch im Westen bekannt sind. Jeder Benutzer wählt beim ersten Mal, und die Auswahl wird im Browser gespeichert.',
        '**IMDb auf den Postern:** Mit einem OMDb-Schlüssel unter **Admin → Integrationen** zeigen die Poster unter **Wunsch hinzufügen** die Bewertung von IMDb zusammen mit der von TMDB. Die Bewertungen werden gespeichert, damit das Tageslimit eines kostenlosen Schlüssels länger reicht.',
        '**Guiderr für Windows:** Ein Installationsprogramm richtet Guiderr als Dienst im Hintergrund unter Windows 10 und 11 ein, ohne Docker. Es liegt der Veröffentlichung auf GitHub bei.',
      ],
      fr: [
        '**Titres asiatiques :** Sous **Ajouter un souhait**, vous choisissez si les listes incluent ou excluent les titres asiatiques. *Exclure* garde ceux qui sont aussi bien connus en Occident. Chaque utilisateur choisit la première fois, et le choix est mémorisé dans le navigateur.',
        '**IMDb sur les affiches :** Avec une clé OMDb sous **Admin → Intégrations**, les affiches sous **Ajouter un souhait** montrent la note d’IMDb avec celle de TMDB. Les notes sont enregistrées, pour que la limite quotidienne d’une clé gratuite dure plus longtemps.',
        '**Guiderr pour Windows :** Un programme d’installation met en place Guiderr comme service en arrière-plan sous Windows 10 et 11, sans Docker. Il est joint à la version sur GitHub.',
      ],
      es: [
        '**Títulos asiáticos:** En **Añadir solicitud** eliges si las listas incluyen o excluyen los títulos asiáticos. *Excluir* conserva los que también son muy conocidos en Occidente. Cada usuario elige la primera vez, y la elección se recuerda en el navegador.',
        '**IMDb en los carteles:** Con una clave de OMDb en **Admin → Integraciones**, los carteles de **Añadir solicitud** muestran la nota de IMDb junto a la de TMDB. Las notas se guardan, para que el límite diario de una clave gratuita dure más.',
        '**Guiderr para Windows:** Un instalador configura Guiderr como servicio en segundo plano en Windows 10 y 11, sin Docker. Está adjunto a la versión en GitHub.',
      ],
      it: [
        '**Titoli asiatici:** In **Aggiungi richiesta** scegli se le liste includono o escludono i titoli asiatici. *Escludi* mantiene quelli ben noti anche in Occidente. Ogni utente sceglie la prima volta, e la scelta viene ricordata nel browser.',
        '**IMDb sulle locandine:** Con una chiave OMDb in **Admin → Integrazioni**, le locandine in **Aggiungi richiesta** mostrano il voto di IMDb insieme a quello di TMDB. I voti vengono salvati, così il limite giornaliero di una chiave gratuita dura di più.',
        '**Guiderr per Windows:** Un programma di installazione configura Guiderr come servizio in background su Windows 10 e 11, senza Docker. È allegato alla versione su GitHub.',
      ],
      pt: [
        '**Títulos asiáticos:** Em **Fazer pedido** você escolhe se as listas incluem ou excluem títulos asiáticos. *Excluir* mantém os que também são bem conhecidos no Ocidente. Cada usuário escolhe na primeira vez, e a escolha fica salva no navegador.',
        '**IMDb nos pôsteres:** Com uma chave do OMDb em **Admin → Integrações**, os pôsteres em **Fazer pedido** mostram a nota do IMDb junto com a do TMDB. As notas ficam salvas, para que o limite diário de uma chave gratuita renda mais.',
        '**Guiderr para Windows:** Um instalador configura o Guiderr como serviço em segundo plano no Windows 10 e 11, sem Docker. Ele está anexado à versão no GitHub.',
      ],
      nl: [
        '**Aziatische titels:** Onder **Wens toevoegen** kies je of de lijsten Aziatische titels tonen of uitsluiten. *Uitsluiten* behoudt titels die ook in het Westen bekend zijn. Elke gebruiker kiest de eerste keer, en de keuze wordt in de browser onthouden.',
        '**IMDb op de posters:** Met een OMDb-sleutel onder **Admin → Integraties** tonen de posters onder **Wens toevoegen** het cijfer van IMDb samen met dat van TMDB. De cijfers worden bewaard, zodat de daglimiet van een gratis sleutel langer meegaat.',
        '**Guiderr voor Windows:** Een installatieprogramma stelt Guiderr in als service op de achtergrond in Windows 10 en 11, zonder Docker. Het zit bij de release op GitHub.',
      ],
      pl: [
        '**Tytuły azjatyckie:** W sekcji **Dodaj prośbę** wybierasz, czy listy mają uwzględniać, czy wykluczać tytuły azjatyckie. *Wyklucz* zachowuje te, które są dobrze znane także na Zachodzie. Każdy użytkownik wybiera za pierwszym razem, a wybór jest zapamiętywany w przeglądarce.',
        '**IMDb na plakatach:** Z kluczem OMDb w **Admin → Integracje** plakaty w sekcji **Dodaj prośbę** pokazują ocenę z IMDb razem z oceną z TMDB. Oceny są zapisywane, dzięki czemu dzienny limit darmowego klucza wystarcza na dłużej.',
        '**Guiderr dla Windows:** Instalator konfiguruje Guiderr jako usługę działającą w tle w systemach Windows 10 i 11, bez Dockera. Jest dołączony do wydania na GitHubie.',
      ],
    },
    updates: [
      {
        version: '2.3.1',
        date: '2027-01-01',
        items: {
          no: [
            '**Lister for landet ditt:** Listene under **Legg til ønske** følger landet som hører til språket. Titler derfra og det som er populært på strømmetjenestene der, løftes fram, i Norden også titler fra nabolandene. Titler fra resten av verden vises når de er godt kjent.',
            '**Windows Server:** Installasjonsfilen for Windows er nå testet på Windows Server 2022 og 2025.',
          ],
          sv: [
            '**Listor för ditt land:** Listorna under **Lägg till önskemål** följer landet som hör till språket. Titlar därifrån och det som är populärt på streamingtjänsterna där lyfts fram, i Norden även titlar från grannländerna. Titlar från resten av världen visas när de är välkända.',
            '**Windows Server:** Installationsfilen för Windows är nu testad på Windows Server 2022 och 2025.',
          ],
          da: [
            '**Lister for dit land:** Listerne under **Tilføj ønske** følger det land, der hører til sproget. Titler derfra og det, der er populært på streamingtjenesterne der, fremhæves, i Norden også titler fra nabolandene. Titler fra resten af verden vises, når de er velkendte.',
            '**Windows Server:** Installationsfilen til Windows er nu testet på Windows Server 2022 og 2025.',
          ],
          fi: [
            '**Listat omalle maallesi:** Kohdan **Lisää toive** listat seuraavat kieltä vastaavaa maata. Sikäläiset nimikkeet ja maan suoratoistopalveluissa suositut nimikkeet nostetaan esiin, Pohjoismaissa myös naapurimaiden nimikkeet. Muun maailman nimikkeet näytetään, kun ne ovat hyvin tunnettuja.',
            '**Windows Server:** Windowsin asennustiedosto on nyt testattu Windows Server 2022:lla ja 2025:llä.',
          ],
          en: [
            '**Lists for your country:** The lists under **Add a wish** follow the country that matches the language. Titles made there and what is popular on its streaming services are brought forward, in the Nordic countries also titles from the neighbours. Titles from the rest of the world are shown when they are well known.',
            '**Windows Server:** The Windows installer is now tested on Windows Server 2022 and 2025.',
          ],
          de: [
            '**Listen für dein Land:** Die Listen unter **Wunsch hinzufügen** richten sich nach dem Land, das zur Sprache gehört. Titel von dort und was bei den Streamingdiensten dort beliebt ist, werden hervorgehoben, in den nordischen Ländern auch Titel der Nachbarländer. Titel aus dem Rest der Welt erscheinen, wenn sie gut bekannt sind.',
            '**Windows Server:** Das Installationsprogramm für Windows ist jetzt auf Windows Server 2022 und 2025 getestet.',
          ],
          fr: [
            '**Des listes pour votre pays :** Les listes sous **Ajouter un souhait** suivent le pays qui correspond à la langue. Les titres de ce pays et ceux qui sont populaires sur ses services de streaming sont mis en avant, et dans les pays nordiques aussi ceux des pays voisins. Les titres du reste du monde apparaissent quand ils sont bien connus.',
            '**Windows Server :** Le programme d’installation pour Windows est maintenant testé sur Windows Server 2022 et 2025.',
          ],
          es: [
            '**Listas para tu país:** Las listas de **Añadir solicitud** siguen el país que corresponde al idioma. Se destacan los títulos de allí y lo que es popular en sus servicios de streaming, y en los países nórdicos también los títulos de los países vecinos. Los títulos del resto del mundo aparecen cuando son muy conocidos.',
            '**Windows Server:** El instalador para Windows ya está probado en Windows Server 2022 y 2025.',
          ],
          it: [
            '**Liste per il tuo paese:** Le liste in **Aggiungi richiesta** seguono il paese che corrisponde alla lingua. I titoli di quel paese e ciò che è popolare sui suoi servizi di streaming vengono messi in evidenza, nei paesi nordici anche i titoli dei paesi vicini. I titoli dal resto del mondo appaiono quando sono ben noti.',
            '**Windows Server:** Il programma di installazione per Windows è ora testato su Windows Server 2022 e 2025.',
          ],
          pt: [
            '**Listas para o seu país:** As listas em **Fazer pedido** seguem o país que corresponde ao idioma. Os títulos de lá e o que é popular nos serviços de streaming do país ganham destaque, e nos países nórdicos também os títulos dos países vizinhos. Títulos do resto do mundo aparecem quando são bem conhecidos.',
            '**Windows Server:** O instalador para Windows agora é testado no Windows Server 2022 e 2025.',
          ],
          nl: [
            '**Lijsten voor je land:** De lijsten onder **Wens toevoegen** volgen het land dat bij de taal hoort. Titels uit dat land en wat populair is op de streamingdiensten daar krijgen voorrang, in de Noordse landen ook titels uit de buurlanden. Titels uit de rest van de wereld verschijnen als ze bekend zijn.',
            '**Windows Server:** Het installatieprogramma voor Windows is nu getest op Windows Server 2022 en 2025.',
          ],
          pl: [
            '**Listy dla Twojego kraju:** Listy w sekcji **Dodaj prośbę** są dopasowane do kraju odpowiadającego językowi. Wyróżniane są tytuły stamtąd i to, co jest popularne w tamtejszych serwisach streamingowych, a w krajach nordyckich także tytuły z krajów sąsiednich. Tytuły z reszty świata pojawiają się, gdy są dobrze znane.',
            '**Windows Server:** Instalator dla Windows jest teraz testowany w systemach Windows Server 2022 i 2025.',
          ],
        },
      },
      {
        version: '2.3.5',
        date: '2027-01-01',
        items: {
          no: [
            '**Raspberry Pi:** Guiderr kan nå kjøre i Docker på Raspberry Pi 3, 4, 5 og Zero 2 W med 64-biters system, og på andre 64-biters ARM-maskiner. Installasjonsskriptet bruker Docker der også, og sier fra hvis systemet er 32-biters.',
          ],
          sv: [
            '**Raspberry Pi:** Guiderr kan nu köras i Docker på Raspberry Pi 3, 4, 5 och Zero 2 W med 64-bitars system, och på andra 64-bitars ARM-enheter. Installationsskriptet använder Docker även där och säger till om systemet är 32-bitars.',
          ],
          da: [
            '**Raspberry Pi:** Guiderr kan nu køre i Docker på Raspberry Pi 3, 4, 5 og Zero 2 W med et 64-bit system og på andre 64-bit ARM-enheder. Installationsscriptet bruger også Docker der og siger til, hvis systemet er 32-bit.',
          ],
          fi: [
            '**Raspberry Pi:** Guiderr toimii nyt Dockerissa Raspberry Pi 3-, 4-, 5- ja Zero 2 W -laitteilla, joissa on 64-bittinen järjestelmä, sekä muilla 64-bittisillä ARM-laitteilla. Asennusskripti käyttää Dockeria myös niillä ja ilmoittaa, jos järjestelmä on 32-bittinen.',
          ],
          en: [
            '**Raspberry Pi:** Guiderr now runs in Docker on Raspberry Pi 3, 4, 5 and Zero 2 W with a 64-bit system, and on other 64-bit ARM devices. The install script uses Docker there too, and says so if the system is 32-bit.',
          ],
          de: [
            '**Raspberry Pi:** Guiderr läuft jetzt in Docker auf Raspberry Pi 3, 4, 5 und Zero 2 W mit 64-Bit-System und auf anderen 64-Bit-ARM-Geräten. Das Installationsskript nutzt auch dort Docker und meldet, wenn das System 32-Bit ist.',
          ],
          fr: [
            '**Raspberry Pi :** Guiderr fonctionne maintenant dans Docker sur Raspberry Pi 3, 4, 5 et Zero 2 W avec un système 64 bits, et sur d’autres appareils ARM 64 bits. Le script d’installation y utilise aussi Docker et prévient si le système est en 32 bits.',
          ],
          es: [
            '**Raspberry Pi:** Guiderr ya funciona en Docker en Raspberry Pi 3, 4, 5 y Zero 2 W con un sistema de 64 bits, y en otros equipos ARM de 64 bits. El script de instalación también usa Docker en ellos y avisa si el sistema es de 32 bits.',
          ],
          it: [
            '**Raspberry Pi:** Guiderr ora funziona in Docker su Raspberry Pi 3, 4, 5 e Zero 2 W con un sistema a 64 bit, e su altri dispositivi ARM a 64 bit. Lo script di installazione usa Docker anche lì e avvisa se il sistema è a 32 bit.',
          ],
          pt: [
            '**Raspberry Pi:** O Guiderr agora roda no Docker em Raspberry Pi 3, 4, 5 e Zero 2 W com sistema de 64 bits, e em outros aparelhos ARM de 64 bits. O script de instalação também usa o Docker neles e avisa se o sistema for de 32 bits.',
          ],
          nl: [
            '**Raspberry Pi:** Guiderr draait nu in Docker op Raspberry Pi 3, 4, 5 en Zero 2 W met een 64-bits systeem, en op andere 64-bits ARM-apparaten. Het installatiescript gebruikt daar ook Docker en meldt het als het systeem 32-bits is.',
          ],
          pl: [
            '**Raspberry Pi:** Guiderr działa teraz w Dockerze na Raspberry Pi 3, 4, 5 i Zero 2 W z systemem 64-bitowym oraz na innych 64-bitowych urządzeniach ARM. Skrypt instalacyjny także tam używa Dockera i informuje, jeśli system jest 32-bitowy.',
          ],
        },
      },
    ],
  },
  {
    version: '2.2.0',
    date: '2026-12-28',
    items: {
      no: [
        '**IMDb-vurdering:** Med en gratis API-nøkkel fra OMDb under **Admin → Integrasjoner** viser tittelvinduet og ønskedialogen vurderingen fra IMDb ved siden av den fra TMDB.',
        '**Rett til tittelen:** *Tilgjengelig* åpner tittelen i Plex, Jellyfin eller Emby, i guiden, på ønskene og i tittelvinduet, og e-posten om at et ønske er klart, har den samme lenken. For Jellyfin og Emby fyller du ut **Adresse for brukere** hvis Guiderr når serveren på en adresse brukerne ikke kan åpne.',
        '**Standard i stedet for 4K:** Et ønske i 4K kan avslås i 4K og godkjennes i standard kvalitet på én gang, med en årsak om du vil. Brukeren får beskjed i appen og på e-post.',
        '**Kvalitetsprofilen huskes:** Godkjenningsdialogen starter på profilen du valgte sist, for hver Sonarr og Radarr.',
        '**Enklere å velge administratorer:** Administratorrollen er nå en avkrysningsboks, **Administrator i Guiderr**, på hver bruker, med en forklaring: den gir ingen ekstra rettigheter på medieserveren. Guiderr spør før du fjerner din egen rolle eller tilgang.',
        '**Navn følger medieserveren:** Et navn som endres på medieserveren, endres i Guiderr ved neste innlogging, også på tidligere ønsker, og en administrator kan gi hvem som helst et annet navn i Guiderr.',
        '**Adminpanelet på mobil:** En pil viser at menyen og fanene fortsetter utenfor skjermen, og den valgte fanen rulles fram.',
      ],
      sv: [
        '**Betyg från IMDb:** Med en gratis API-nyckel från OMDb under **Admin → Integrationer** visar titelfönstret och önskemålsdialogen betyget från IMDb bredvid det från TMDB.',
        '**Direkt till titeln:** *Tillgänglig* öppnar titeln i Plex, Jellyfin eller Emby, i guiden, bland önskemålen och i titelfönstret, och e-postmeddelandet om att ett önskemål är klart har samma länk. För Jellyfin och Emby fyller du i **Adress för användare** om Guiderr når servern på en adress som användarna inte kan öppna.',
        '**Standard i stället för 4K:** Ett önskemål i 4K kan avslås i 4K och godkännas i standardkvalitet på en gång, med en orsak om du vill. Användaren får veta det i appen och via e-post.',
        '**Kvalitetsprofilen sparas:** Godkännandedialogen börjar på den profil du valde senast, för varje Sonarr och Radarr.',
        '**Lättare att välja administratörer:** Administratörsrollen är nu en kryssruta, **Administratör i Guiderr**, på varje användare, med en förklaring: den ger inga extra rättigheter på medieservern. Guiderr frågar innan du tar bort din egen roll eller åtkomst.',
        '**Namn följer medieservern:** Ett namn som ändras på medieservern ändras i Guiderr vid nästa inloggning, även på tidigare önskemål, och en administratör kan ge vem som helst ett annat namn i Guiderr.',
        '**Adminpanelen på mobilen:** En pil visar att menyn och flikarna fortsätter utanför skärmen, och den valda fliken rullas fram.',
      ],
      da: [
        '**Bedømmelser fra IMDb:** Med en gratis API-nøgle fra OMDb under **Admin → Integrationer** viser titelvinduet og ønskedialogen bedømmelsen fra IMDb ved siden af den fra TMDB.',
        '**Direkte til titlen:** *Tilgængelig* åbner titlen i Plex, Jellyfin eller Emby, i guiden, ved ønskerne og i titelvinduet, og e-mailen om, at et ønske er klar, har samme link. Til Jellyfin og Emby udfylder du **Adresse til brugere**, hvis Guiderr når serveren på en adresse, som brugerne ikke kan åbne.',
        '**Standard i stedet for 4K:** Et ønske i 4K kan afvises i 4K og godkendes i standardkvalitet på én gang, med en årsag, hvis du vil. Brugeren får besked i appen og pr. e-mail.',
        '**Kvalitetsprofilen huskes:** Godkendelsesdialogen starter på den profil, du valgte sidst, for hver Sonarr og Radarr.',
        '**Lettere at vælge administratorer:** Administratorrollen er nu et afkrydsningsfelt, **Administrator i Guiderr**, ved hver bruger, med en forklaring: den giver ingen ekstra rettigheder på medieserveren. Guiderr spørger, før du fjerner din egen rolle eller adgang.',
        '**Navne følger medieserveren:** Et navn, der ændres på medieserveren, ændres i Guiderr ved næste login, også på tidligere ønsker, og en administrator kan give hvem som helst et andet navn i Guiderr.',
        '**Adminpanelet på mobilen:** En pil viser, at menuen og fanerne fortsætter uden for skærmen, og den valgte fane rulles frem.',
      ],
      fi: [
        '**IMDb-arviot:** Kun lisäät ilmaisen OMDb-API-avaimen kohdassa **Admin → Integraatiot**, nimikkeen ikkuna ja toiveen ikkuna näyttävät IMDb-arvion TMDB:n arvion vieressä.',
        '**Suoraan nimikkeeseen:** *Saatavilla* avaa nimikkeen Plexissä, Jellyfinissä tai Embyssä oppaassa, toiveissa ja nimikkeen ikkunassa, ja sähköpostissa toiveen valmistumisesta on sama linkki. Jellyfinille ja Embylle täytä **Osoite käyttäjille**, jos Guiderr tavoittaa palvelimen osoitteesta, jota käyttäjät eivät voi avata.',
        '**Vakio 4K:n sijaan:** 4K-toiveen voi hylätä 4K:na ja hyväksyä vakiolaatuisena yhdellä kertaa, halutessasi syyn kera. Käyttäjä saa tiedon sovelluksessa ja sähköpostilla.',
        '**Laatuprofiili muistetaan:** Hyväksyntäikkuna aloittaa profiilista, jonka valitsit viimeksi, kullekin Sonarrille ja Radarrille erikseen.',
        '**Ylläpitäjien valinta on helpompaa:** Ylläpitäjän rooli on nyt valintaruutu **Guiderrin ylläpitäjä** jokaisen käyttäjän kohdalla, selityksen kera: se ei anna lisäoikeuksia mediapalvelimella. Guiderr kysyy, ennen kuin poistat oman roolisi tai pääsysi.',
        '**Nimet seuraavat mediapalvelinta:** Mediapalvelimella muutettu nimi muuttuu Guiderrissa seuraavalla kirjautumisella, myös aiemmissa toiveissa, ja ylläpitäjä voi antaa kenelle tahansa toisen nimen Guiderrissa.',
        '**Hallintapaneeli puhelimessa:** Nuoli näyttää, että valikko ja välilehdet jatkuvat näytön ulkopuolelle, ja valittu välilehti vieritetään näkyviin.',
      ],
      en: [
        '**IMDb ratings:** With a free OMDb API key under **Admin → Integrations**, the title window and the wish dialog show the IMDb rating next to TMDB’s.',
        '**Straight to the title:** *Available* opens the title in Plex, Jellyfin or Emby, in the guide, on wishes and in the title window, and the e-mail that a wish is ready has the same link. For Jellyfin and Emby, fill in **Address for users** if Guiderr reaches the server on an address your users cannot open.',
        '**Standard instead of 4K:** A 4K wish can be declined in 4K and approved in Standard quality in one go, with a reason if you like. The user is told in the app and by e-mail.',
        '**The quality profile is remembered:** The approve dialog starts on the profile you chose the last time, for each Sonarr and Radarr.',
        '**Easier to choose administrators:** The administrator role is now a checkbox, **Guiderr administrator**, on each user, with an explanation: it gives no extra rights on the media server. Guiderr asks before you take away your own role or access.',
        '**Names follow the media server:** A name changed on the media server changes in Guiderr at the next sign-in, also on earlier wishes, and an administrator can give anyone another name in Guiderr.',
        '**The admin panel on phones:** An arrow shows that the menu and the tabs go on beyond the screen, and the selected tab is scrolled into view.',
      ],
      de: [
        '**IMDb-Bewertungen:** Mit einem kostenlosen OMDb-API-Schlüssel unter **Admin → Integrationen** zeigen das Titelfenster und der Wunschdialog die IMDb-Bewertung neben der von TMDB.',
        '**Direkt zum Titel:** *Verfügbar* öffnet den Titel in Plex, Jellyfin oder Emby, im Guide, bei den Wünschen und im Titelfenster, und die E-Mail, dass ein Wunsch bereit ist, enthält denselben Link. Bei Jellyfin und Emby trägst du **Adresse für Nutzer** ein, wenn Guiderr den Server über eine Adresse erreicht, die deine Nutzer nicht öffnen können.',
        '**Standard statt 4K:** Ein 4K-Wunsch kann in einem Schritt in 4K abgelehnt und in Standardqualität genehmigt werden, auf Wunsch mit Begründung. Der Nutzer erfährt es in der App und per E-Mail.',
        '**Das Qualitätsprofil wird gemerkt:** Der Genehmigungsdialog beginnt mit dem Profil, das du zuletzt gewählt hast, für jedes Sonarr und Radarr.',
        '**Administratoren einfacher wählen:** Die Administratorrolle ist jetzt ein Kontrollkästchen, **Guiderr-Administrator**, bei jedem Nutzer, mit Erklärung: Sie gibt keine zusätzlichen Rechte auf dem Medienserver. Guiderr fragt nach, bevor du dir selbst die Rolle oder den Zugang nimmst.',
        '**Namen folgen dem Medienserver:** Ein auf dem Medienserver geänderter Name ändert sich in Guiderr bei der nächsten Anmeldung, auch bei früheren Wünschen, und ein Administrator kann jedem einen anderen Namen in Guiderr geben.',
        '**Das Admin-Panel auf dem Handy:** Ein Pfeil zeigt, dass Menü und Tabs über den Bildschirm hinausgehen, und der gewählte Tab wird ins Bild gescrollt.',
      ],
      fr: [
        '**Notes IMDb :** Avec une clé API OMDb gratuite dans **Admin → Intégrations**, la fenêtre du titre et la fenêtre du souhait affichent la note IMDb à côté de celle de TMDB.',
        '**Directement au titre :** *Disponible* ouvre le titre dans Plex, Jellyfin ou Emby, dans le guide, sur les souhaits et dans la fenêtre du titre, et l’e-mail annonçant qu’un souhait est prêt contient le même lien. Pour Jellyfin et Emby, renseignez **Adresse pour les utilisateurs** si Guiderr joint le serveur à une adresse que vos utilisateurs ne peuvent pas ouvrir.',
        '**Standard au lieu de 4K :** Un souhait en 4K peut être refusé en 4K et approuvé en qualité standard en une seule fois, avec un motif si vous le souhaitez. L’utilisateur est prévenu dans l’application et par e-mail.',
        '**Le profil de qualité est mémorisé :** La fenêtre d’approbation démarre sur le profil choisi la dernière fois, pour chaque Sonarr et Radarr.',
        '**Choisir les administrateurs est plus simple :** Le rôle d’administrateur est désormais une case, **Administrateur de Guiderr**, sur chaque utilisateur, avec une explication : il ne donne aucun droit supplémentaire sur le serveur multimédia. Guiderr demande confirmation avant que vous retiriez votre propre rôle ou accès.',
        '**Les noms suivent le serveur multimédia :** Un nom modifié sur le serveur multimédia change dans Guiderr à la connexion suivante, y compris sur les souhaits précédents, et un administrateur peut donner un autre nom à n’importe qui dans Guiderr.',
        '**Le panneau d’administration sur téléphone :** Une flèche indique que le menu et les onglets continuent au-delà de l’écran, et l’onglet sélectionné défile jusqu’à être visible.',
      ],
      es: [
        '**Valoraciones de IMDb:** Con una clave de API gratuita de OMDb en **Admin → Integraciones**, la ventana del título y la de la solicitud muestran la valoración de IMDb junto a la de TMDB.',
        '**Directo al título:** *Disponible* abre el título en Plex, Jellyfin o Emby, en la guía, en las solicitudes y en la ventana del título, y el correo que avisa de que una solicitud está lista lleva el mismo enlace. Para Jellyfin y Emby, rellena **Dirección para los usuarios** si Guiderr llega al servidor por una dirección que tus usuarios no pueden abrir.',
        '**Estándar en lugar de 4K:** Una solicitud en 4K se puede rechazar en 4K y aprobar en calidad estándar de una vez, con un motivo si quieres. El usuario se entera en la aplicación y por correo.',
        '**Se recuerda el perfil de calidad:** El diálogo de aprobación empieza con el perfil que elegiste la última vez, para cada Sonarr y Radarr.',
        '**Es más fácil elegir administradores:** El rol de administrador es ahora una casilla, **Administrador de Guiderr**, en cada usuario, con una explicación: no da derechos adicionales en el servidor multimedia. Guiderr pregunta antes de que te quites tu propio rol o acceso.',
        '**Los nombres siguen al servidor multimedia:** Un nombre cambiado en el servidor multimedia cambia en Guiderr en el siguiente inicio de sesión, también en solicitudes anteriores, y un administrador puede dar a cualquiera otro nombre en Guiderr.',
        '**El panel de administración en el móvil:** Una flecha indica que el menú y las pestañas siguen fuera de la pantalla, y la pestaña seleccionada se desplaza hasta verse.',
      ],
      it: [
        '**Voti IMDb:** Con una chiave API gratuita di OMDb in **Admin → Integrazioni**, la finestra del titolo e quella della richiesta mostrano il voto IMDb accanto a quello di TMDB.',
        '**Dritti al titolo:** *Disponibile* apre il titolo in Plex, Jellyfin o Emby, nella guida, nelle richieste e nella finestra del titolo, e l’e-mail che avvisa che una richiesta è pronta ha lo stesso link. Per Jellyfin ed Emby compila **Indirizzo per gli utenti** se Guiderr raggiunge il server a un indirizzo che i tuoi utenti non possono aprire.',
        '**Standard invece di 4K:** Una richiesta in 4K può essere rifiutata in 4K e approvata in qualità standard in un solo passaggio, con un motivo se vuoi. L’utente lo viene a sapere nell’app e via e-mail.',
        '**Il profilo di qualità viene ricordato:** La finestra di approvazione parte dal profilo scelto l’ultima volta, per ogni Sonarr e Radarr.',
        '**Scegliere gli amministratori è più semplice:** Il ruolo di amministratore è ora una casella, **Amministratore di Guiderr**, su ogni utente, con una spiegazione: non dà diritti aggiuntivi sul media server. Guiderr chiede conferma prima che tu tolga il tuo stesso ruolo o accesso.',
        '**I nomi seguono il media server:** Un nome cambiato sul media server cambia in Guiderr al prossimo accesso, anche nelle richieste precedenti, e un amministratore può dare a chiunque un altro nome in Guiderr.',
        '**Il pannello di amministrazione sul telefono:** Una freccia mostra che il menu e le schede continuano oltre lo schermo, e la scheda selezionata scorre fino a essere visibile.',
      ],
      pt: [
        '**Notas do IMDb:** Com uma chave de API gratuita do OMDb em **Admin → Integrações**, a janela do título e a do pedido mostram a nota do IMDb ao lado da do TMDB.',
        '**Direto para o título:** *Disponível* abre o título no Plex, Jellyfin ou Emby, no guia, nos pedidos e na janela do título, e o e-mail avisando que um pedido está pronto tem o mesmo link. Para Jellyfin e Emby, preencha **Endereço para os usuários** se o Guiderr acessa o servidor por um endereço que seus usuários não conseguem abrir.',
        '**Padrão em vez de 4K:** Um pedido em 4K pode ser recusado em 4K e aprovado em qualidade padrão de uma só vez, com um motivo se quiser. O usuário fica sabendo pelo app e por e-mail.',
        '**O perfil de qualidade é lembrado:** A janela de aprovação começa no perfil que você escolheu da última vez, para cada Sonarr e Radarr.',
        '**Ficou mais fácil escolher administradores:** O papel de administrador agora é uma caixa de seleção, **Administrador do Guiderr**, em cada usuário, com uma explicação: ele não dá direitos extras no servidor de mídia. O Guiderr pergunta antes que você tire seu próprio papel ou acesso.',
        '**Os nomes seguem o servidor de mídia:** Um nome alterado no servidor de mídia muda no Guiderr no próximo login, também em pedidos anteriores, e um administrador pode dar outro nome a qualquer pessoa no Guiderr.',
        '**O painel de administração no celular:** Uma seta mostra que o menu e as abas continuam além da tela, e a aba selecionada rola até ficar visível.',
      ],
      nl: [
        '**IMDb-beoordelingen:** Met een gratis OMDb-API-sleutel onder **Admin → Integraties** tonen het titelvenster en het wensvenster de IMDb-beoordeling naast die van TMDB.',
        '**Rechtstreeks naar de titel:** *Beschikbaar* opent de titel in Plex, Jellyfin of Emby, in de gids, bij de wensen en in het titelvenster, en de e-mail dat een wens klaarstaat bevat dezelfde link. Vul voor Jellyfin en Emby **Adres voor gebruikers** in als Guiderr de server bereikt op een adres dat je gebruikers niet kunnen openen.',
        '**Standaard in plaats van 4K:** Een 4K-wens kan in één keer in 4K worden afgewezen en in standaardkwaliteit worden goedgekeurd, met een reden als je wilt. De gebruiker hoort het in de app en per e-mail.',
        '**Het kwaliteitsprofiel wordt onthouden:** Het goedkeuringsvenster begint met het profiel dat je de vorige keer koos, voor elke Sonarr en Radarr.',
        '**Beheerders makkelijker kiezen:** De beheerdersrol is nu een selectievakje, **Guiderr-beheerder**, bij elke gebruiker, met uitleg: het geeft geen extra rechten op de mediaserver. Guiderr vraagt het eerst voordat je je eigen rol of toegang afneemt.',
        '**Namen volgen de mediaserver:** Een naam die op de mediaserver wordt gewijzigd, verandert in Guiderr bij de volgende keer inloggen, ook bij eerdere wensen, en een beheerder kan iedereen een andere naam in Guiderr geven.',
        '**Het beheerpaneel op de telefoon:** Een pijl laat zien dat het menu en de tabbladen verder gaan dan het scherm, en het gekozen tabblad schuift in beeld.',
      ],
      pl: [
        '**Oceny z IMDb:** Z darmowym kluczem API OMDb w **Admin → Integracje** okno tytułu i okno prośby pokazują ocenę z IMDb obok oceny z TMDB.',
        '**Prosto do tytułu:** *Dostępna* otwiera tytuł w Plex, Jellyfin lub Emby, w przewodniku, przy prośbach i w oknie tytułu, a e-mail o tym, że prośba jest gotowa, zawiera ten sam link. W przypadku Jellyfin i Emby wypełnij **Adres dla użytkowników**, jeśli Guiderr łączy się z serwerem pod adresem, którego Twoi użytkownicy nie mogą otworzyć.',
        '**Standardowa zamiast 4K:** Prośbę o 4K można za jednym razem odrzucić w 4K i zatwierdzić w jakości standardowej, z powodem, jeśli chcesz. Użytkownik dowiaduje się o tym w aplikacji i z e-maila.',
        '**Profil jakości jest zapamiętywany:** Okno zatwierdzania zaczyna od profilu wybranego ostatnio, osobno dla każdego Sonarr i Radarr.',
        '**Łatwiejszy wybór administratorów:** Rola administratora to teraz pole wyboru, **Administrator Guiderr**, przy każdym użytkowniku, z wyjaśnieniem: nie daje żadnych dodatkowych uprawnień na serwerze multimediów. Guiderr pyta, zanim odbierzesz sobie własną rolę lub dostęp.',
        '**Nazwy podążają za serwerem multimediów:** Nazwa zmieniona na serwerze multimediów zmienia się w Guiderr przy następnym logowaniu, także przy wcześniejszych prośbach, a administrator może nadać każdemu inną nazwę w Guiderr.',
        '**Panel administracyjny na telefonie:** Strzałka pokazuje, że menu i karty wychodzą poza ekran, a wybrana karta przewija się do widoku.',
      ],
    },
  },
  {
    version: '2.1.0',
    date: '2026-12-19',
    items: {
      no: [
        '**Søk med IMDb-lenke:** Lim inn en lenke fra IMDb, eller bare ID-en (tt0903747), under **Legg til ønske**, så finner Guiderr akkurat den tittelen. En lenke til en episode gir serien. Tittelvinduet har også fått en lenke til IMDb.',
        '**Trakt hjelper til der TMDB kommer til kort:** Med Trakt satt opp får søk med få treff også treff fra Trakt, og serier som mangler TVDB-ID hos TMDB, kan nå som regel ønskes.',
        '**Toppmenyen passer på mobil og nettbrett:** Menyen, varslene og språkvalget holder seg innenfor skjermen, også med lange navn.',
        '**Tåler ustabile forbindelser:** Brytes forbindelsen til TMDB eller en annen tjeneste, prøver Guiderr på nytt, og IPv4 først.',
        '**Tydelig feil når e-post ikke kan sendes:** Får ikke Guiderr kontakt med e-postserveren, ser du nå årsaken i stedet for bare «Noe gikk galt».',
        '**Riktig 4K-merke med én Sonarr eller Radarr:** Er den samme serveren lagt inn både som vanlig og som 4K, avgjør kvalitetsprofilen hvilke titler som er 4K. Titler som ligger der i HD, kan nå ønskes i 4K.',
      ],
      sv: [
        '**Sök med IMDb-länk:** Klistra in en länk från IMDb, eller bara id:t (tt0903747), under **Lägg till önskemål**, så hittar Guiderr exakt den titeln. En länk till ett avsnitt ger serien. Titelfönstret har också fått en länk till IMDb.',
        '**Trakt hjälper till där TMDB inte räcker:** Med Trakt konfigurerat får sökningar med få träffar även träffar från Trakt, och serier som saknar TVDB-id på TMDB kan nu oftast önskas.',
        '**Toppmenyn får plats på mobil och surfplatta:** Menyn, aviseringarna och språkvalet håller sig inom skärmen, även med långa namn.',
        '**Klarar ostabila anslutningar:** Om anslutningen till TMDB eller en annan tjänst bryts försöker Guiderr igen, med IPv4 först.',
        '**Tydligt fel när e-post inte kan skickas:** Om Guiderr inte får kontakt med e-postservern ser du nu orsaken i stället för ett allmänt felmeddelande.',
        '**Rätt 4K-märke med en enda Sonarr eller Radarr:** Om samma server är inlagd både som vanlig och som 4K avgör kvalitetsprofilen vilka titlar som är 4K. Titlar som finns där i HD kan nu önskas i 4K.',
      ],
      da: [
        '**Søg med IMDb-link:** Indsæt et link fra IMDb, eller bare id’et (tt0903747), under **Tilføj ønske**, så finder Guiderr præcis den titel. Et link til et afsnit giver serien. Titelvinduet har også fået et link til IMDb.',
        '**Trakt hjælper, hvor TMDB ikke rækker:** Med Trakt sat op får søgninger med få resultater også resultater fra Trakt, og serier, der mangler TVDB-id på TMDB, kan nu som regel ønskes.',
        '**Topmenuen passer på mobil og tablet:** Menuen, notifikationerne og sprogvalget holder sig inden for skærmen, også med lange navne.',
        '**Tåler ustabile forbindelser:** Hvis forbindelsen til TMDB eller en anden tjeneste afbrydes, prøver Guiderr igen, med IPv4 først.',
        '**Tydelig fejl, når e-mail ikke kan sendes:** Hvis Guiderr ikke kan få forbindelse til e-mailserveren, ser du nu årsagen i stedet for en generel fejlmeddelelse.',
        '**Korrekt 4K-mærke med én Sonarr eller Radarr:** Er den samme server sat op både som almindelig og som 4K, afgør kvalitetsprofilen, hvilke titler der er 4K. Titler, der ligger der i HD, kan nu ønskes i 4K.',
      ],
      fi: [
        '**Hae IMDb-linkillä:** Liitä IMDb-linkki tai pelkkä tunnus (tt0903747) **Lisää toive** -sivun hakuun, niin Guiderr löytää juuri sen nimikkeen. Jakson linkki antaa sarjan. Nimikkeen ikkunassa on nyt myös linkki IMDb:hen.',
        '**Trakt auttaa, kun TMDB ei riitä:** Kun Trakt on käytössä, vähän tuloksia antavat haut saavat tuloksia myös Traktista, ja sarjoja, joilta puuttuu TVDB-tunnus TMDB:ssä, voi nyt yleensä toivoa.',
        '**Ylävalikko mahtuu puhelimeen ja tablettiin:** Valikko, ilmoitukset ja kielivalinta pysyvät näytöllä myös pitkillä nimillä.',
        '**Kestää epävakaita yhteyksiä:** Jos yhteys TMDB:hen tai muuhun palveluun katkeaa, Guiderr yrittää uudelleen, ensin IPv4:llä.',
        '**Selkeä virhe, kun sähköposti ei lähde:** Jos Guiderr ei saa yhteyttä sähköpostipalvelimeen, näet nyt syyn yleisen virheilmoituksen sijaan.',
        '**Oikea 4K-merkintä yhdellä Sonarrilla tai Radarrilla:** Jos sama palvelin on lisätty sekä tavalliseksi että 4K-palvelimeksi, laatuprofiili ratkaisee, mitkä nimikkeet ovat 4K:ta. HD-laatuisina olevia nimikkeitä voi nyt toivoa 4K:na.',
      ],
      en: [
        '**Search by IMDb link:** Paste a link from IMDb, or just the id (tt0903747), under **Add a wish**, and Guiderr finds exactly that title. A link to an episode gives its series. The title window now links to IMDb too.',
        '**Trakt helps where TMDB falls short:** With Trakt set up, searches with few hits also show hits from Trakt, and series without a TVDB id on TMDB can now usually be wished for.',
        '**The top menu fits on phones and tablets:** The menu, the notifications and the language list stay inside the screen, also with long names.',
        '**Copes with unstable connections:** If the connection to TMDB or another service is broken off, Guiderr tries again, with IPv4 first.',
        '**A clear error when e-mail cannot be sent:** If Guiderr cannot reach the mail server, you now see why instead of just “Something went wrong”.',
        '**Correct 4K marks with a single Sonarr or Radarr:** If the same server is entered both as the regular one and as 4K, the quality profile now decides which titles are 4K. Titles it has in HD can now be wished for in 4K.',
      ],
      de: [
        '**Suche per IMDb-Link:** Füge unter **Wunsch hinzufügen** einen Link von IMDb oder nur die ID (tt0903747) ein, und Guiderr findet genau diesen Titel. Ein Link zu einer Folge führt zur Serie. Das Titelfenster verlinkt jetzt auch auf IMDb.',
        '**Trakt hilft, wo TMDB nicht reicht:** Ist Trakt eingerichtet, zeigen Suchen mit wenigen Treffern auch Treffer von Trakt, und Serien ohne TVDB-ID auf TMDB können jetzt meist gewünscht werden.',
        '**Das obere Menü passt auf Handy und Tablet:** Menü, Mitteilungen und Sprachauswahl bleiben im Bildschirm, auch bei langen Namen.',
        '**Kommt mit instabilen Verbindungen zurecht:** Bricht die Verbindung zu TMDB oder einem anderen Dienst ab, versucht Guiderr es erneut, zuerst über IPv4.',
        '**Klare Fehlermeldung, wenn E-Mails nicht gesendet werden können:** Ist der E-Mail-Server nicht erreichbar, siehst du jetzt den Grund statt einer allgemeinen Fehlermeldung.',
        '**Richtige 4K-Kennzeichnung mit nur einem Sonarr oder Radarr:** Ist derselbe Server sowohl als normaler als auch als 4K-Server eingetragen, entscheidet jetzt das Qualitätsprofil, welche Titel 4K sind. Titel, die dort in HD liegen, können jetzt in 4K gewünscht werden.',
      ],
      fr: [
        '**Recherche par lien IMDb :** Collez un lien IMDb, ou seulement l’identifiant (tt0903747), dans **Ajouter un souhait**, et Guiderr trouve exactement ce titre. Un lien vers un épisode donne sa série. La fenêtre du titre renvoie désormais aussi vers IMDb.',
        '**Trakt aide là où TMDB ne suffit pas :** Avec Trakt configuré, les recherches donnant peu de résultats affichent aussi ceux de Trakt, et les séries sans ID TVDB sur TMDB peuvent désormais le plus souvent être souhaitées.',
        '**Le menu du haut tient sur téléphone et tablette :** Le menu, les notifications et le choix de la langue restent dans l’écran, même avec des noms longs.',
        '**Résiste aux connexions instables :** Si la connexion à TMDB ou à un autre service est coupée, Guiderr réessaie, d’abord en IPv4.',
        '**Une erreur claire quand l’e-mail ne part pas :** Si Guiderr ne peut pas joindre le serveur e-mail, vous en voyez désormais la raison au lieu d’un message d’erreur général.',
        '**Marque 4K correcte avec un seul Sonarr ou Radarr :** Si le même serveur est saisi à la fois comme serveur normal et comme serveur 4K, le profil de qualité détermine désormais quels titres sont en 4K. Les titres présents en HD peuvent maintenant être souhaités en 4K.',
      ],
      es: [
        '**Búsqueda por enlace de IMDb:** Pega un enlace de IMDb, o solo el ID (tt0903747), en **Añadir solicitud**, y Guiderr encuentra exactamente ese título. Un enlace a un episodio lleva a su serie. La ventana del título ahora también enlaza a IMDb.',
        '**Trakt ayuda donde TMDB no llega:** Con Trakt configurado, las búsquedas con pocos resultados muestran también los de Trakt, y las series sin ID de TVDB en TMDB ahora casi siempre se pueden solicitar.',
        '**El menú superior cabe en móviles y tabletas:** El menú, las notificaciones y la lista de idiomas se mantienen dentro de la pantalla, también con nombres largos.',
        '**Soporta conexiones inestables:** Si se corta la conexión con TMDB u otro servicio, Guiderr lo intenta de nuevo, primero por IPv4.',
        '**Un error claro cuando el correo no se envía:** Si Guiderr no puede conectar con el servidor de correo, ahora ves el motivo en lugar de un mensaje de error genérico.',
        '**Marca 4K correcta con un solo Sonarr o Radarr:** Si el mismo servidor está configurado como normal y como 4K, el perfil de calidad decide ahora qué títulos son 4K. Los títulos que están en HD ahora se pueden solicitar en 4K.',
      ],
      it: [
        '**Ricerca con link IMDb:** Incolla un link di IMDb, o solo l’ID (tt0903747), in **Aggiungi richiesta**, e Guiderr trova proprio quel titolo. Un link a un episodio porta alla serie. La finestra del titolo ora rimanda anche a IMDb.',
        '**Trakt aiuta dove TMDB non basta:** Con Trakt configurato, le ricerche con pochi risultati mostrano anche quelli di Trakt, e le serie senza ID TVDB su TMDB ora di solito si possono richiedere.',
        '**Il menu in alto entra su telefoni e tablet:** Il menu, le notifiche e la scelta della lingua restano dentro lo schermo, anche con nomi lunghi.',
        '**Regge le connessioni instabili:** Se la connessione a TMDB o a un altro servizio si interrompe, Guiderr riprova, prima con IPv4.',
        '**Un errore chiaro quando l’e-mail non parte:** Se Guiderr non riesce a raggiungere il server e-mail, ora vedi il motivo invece di un messaggio di errore generico.',
        '**Etichetta 4K corretta con un solo Sonarr o Radarr:** Se lo stesso server è inserito sia come normale sia come 4K, ora è il profilo di qualità a decidere quali titoli sono in 4K. I titoli presenti in HD ora si possono richiedere in 4K.',
      ],
      pt: [
        '**Busca por link do IMDb:** Cole um link do IMDb, ou só o ID (tt0903747), em **Fazer pedido**, e o Guiderr encontra exatamente aquele título. Um link para um episódio leva à série. A janela do título agora também tem um link para o IMDb.',
        '**O Trakt ajuda onde o TMDB não basta:** Com o Trakt configurado, buscas com poucos resultados mostram também os do Trakt, e séries sem ID do TVDB no TMDB agora geralmente podem ser pedidas.',
        '**O menu superior cabe em celulares e tablets:** O menu, as notificações e a lista de idiomas ficam dentro da tela, mesmo com nomes longos.',
        '**Lida com conexões instáveis:** Se a conexão com o TMDB ou outro serviço cair, o Guiderr tenta de novo, primeiro por IPv4.',
        '**Um erro claro quando o e-mail não é enviado:** Se o Guiderr não conseguir acessar o servidor de e-mail, agora você vê o motivo em vez de uma mensagem de erro genérica.',
        '**Marca 4K correta com um só Sonarr ou Radarr:** Se o mesmo servidor estiver configurado como normal e como 4K, o perfil de qualidade agora decide quais títulos são 4K. Títulos que estão lá em HD agora podem ser pedidos em 4K.',
      ],
      nl: [
        '**Zoeken met een IMDb-link:** Plak een link van IMDb, of alleen het ID (tt0903747), bij **Wens toevoegen**, en Guiderr vindt precies die titel. Een link naar een aflevering geeft de serie. Het titelvenster linkt nu ook naar IMDb.',
        '**Trakt helpt waar TMDB tekortschiet:** Met Trakt ingesteld tonen zoekopdrachten met weinig resultaten ook die van Trakt, en series zonder TVDB-ID op TMDB kunnen nu meestal worden gewenst.',
        '**Het bovenmenu past op telefoon en tablet:** Het menu, de meldingen en de taalkeuze blijven binnen het scherm, ook bij lange namen.',
        '**Kan tegen instabiele verbindingen:** Als de verbinding met TMDB of een andere dienst wegvalt, probeert Guiderr het opnieuw, eerst via IPv4.',
        '**Een duidelijke fout als e-mail niet wordt verstuurd:** Kan Guiderr de e-mailserver niet bereiken, dan zie je nu de reden in plaats van een algemene foutmelding.',
        '**Juiste 4K-markering met één Sonarr of Radarr:** Is dezelfde server zowel als gewone als 4K-server ingevoerd, dan bepaalt het kwaliteitsprofiel nu welke titels 4K zijn. Titels die er in HD staan, kunnen nu in 4K worden gewenst.',
      ],
      pl: [
        '**Wyszukiwanie po linku IMDb:** Wklej link z IMDb albo sam identyfikator (tt0903747) w **Dodaj prośbę**, a Guiderr znajdzie dokładnie ten tytuł. Link do odcinka prowadzi do serialu. Okno tytułu ma teraz także link do IMDb.',
        '**Trakt pomaga tam, gdzie TMDB nie wystarcza:** Gdy Trakt jest skonfigurowany, wyszukiwania z małą liczbą wyników pokazują też wyniki z Trakt, a o seriale bez identyfikatora TVDB w TMDB można teraz zwykle poprosić.',
        '**Górne menu mieści się na telefonach i tabletach:** Menu, powiadomienia i wybór języka pozostają w obrębie ekranu, także przy długich nazwach.',
        '**Radzi sobie z niestabilnym połączeniem:** Gdy połączenie z TMDB lub inną usługą zostanie zerwane, Guiderr próbuje ponownie, najpierw przez IPv4.',
        '**Jasny błąd, gdy e-mail nie zostanie wysłany:** Jeśli Guiderr nie może połączyć się z serwerem poczty, widzisz teraz przyczynę zamiast ogólnego komunikatu o błędzie.',
        '**Poprawne oznaczenie 4K przy jednym Sonarr lub Radarr:** Jeśli ten sam serwer jest wpisany jako zwykły i jako 4K, o tym, które tytuły są w 4K, decyduje teraz profil jakości. O tytuły, które są tam w HD, można teraz poprosić w 4K.',
      ],
    },
  },
  {
    version: '2.0.0',
    date: '2026-12-07',
    items: {
      no: [
        '**Jellyfin og Emby:** Guiderr fungerer nå med Jellyfin og Emby i tillegg til Plex. Den første administratoren velger medieserveren ved oppsettet, og alle logger inn med kontoen sin der: Jellyfin og Emby med brukernavn og passord, og Jellyfin også med Quick Connect.',
        '**Én medieserver per installasjon:** Eksisterende installasjoner fortsetter med Plex, med alle brukere, ønsker og innstillinger.',
        '**Ute av beta:** Guiderr 2.0 er den første stabile versjonen.',
      ],
      sv: [
        '**Jellyfin och Emby:** Guiderr fungerar nu med Jellyfin och Emby förutom Plex. Den första administratören väljer medieserver vid konfigurationen, och alla loggar in med sitt konto där: Jellyfin och Emby med användarnamn och lösenord, och Jellyfin även med Quick Connect.',
        '**En medieserver per installation:** Befintliga installationer fortsätter med Plex, med alla användare, önskemål och inställningar.',
        '**Ur beta:** Guiderr 2.0 är den första stabila versionen.',
      ],
      da: [
        '**Jellyfin og Emby:** Guiderr fungerer nu med Jellyfin og Emby ud over Plex. Den første administrator vælger medieserveren ved opsætningen, og alle logger ind med deres konto der: Jellyfin og Emby med brugernavn og adgangskode, og Jellyfin også med Quick Connect.',
        '**Én medieserver pr. installation:** Eksisterende installationer fortsætter med Plex, med alle brugere, ønsker og indstillinger.',
        '**Ude af beta:** Guiderr 2.0 er den første stabile version.',
      ],
      fi: [
        '**Jellyfin ja Emby:** Guiderr toimii nyt Plexin lisäksi myös Jellyfinin ja Embyn kanssa. Ensimmäinen ylläpitäjä valitsee mediapalvelimen käyttöönotossa, ja kaikki kirjautuvat sen tilillään: Jellyfin ja Emby käyttäjänimellä ja salasanalla, Jellyfin myös Quick Connectilla.',
        '**Yksi mediapalvelin asennusta kohden:** Nykyiset asennukset jatkavat Plexillä kaikkine käyttäjineen, toiveineen ja asetuksineen.',
        '**Pois betasta:** Guiderr 2.0 on ensimmäinen vakaa versio.',
      ],
      en: [
        '**Jellyfin and Emby:** Guiderr now works with Jellyfin and Emby as well as Plex. The first administrator chooses the media server when setting up, and everyone signs in with their account on it: Jellyfin and Emby with username and password, and Jellyfin also with Quick Connect.',
        '**One media server per installation:** Existing installations stay on Plex, with all users, wishes and settings.',
        '**Out of beta:** Guiderr 2.0 is the first stable version.',
      ],
      de: [
        '**Jellyfin und Emby:** Guiderr funktioniert jetzt neben Plex auch mit Jellyfin und Emby. Der erste Administrator wählt den Medienserver bei der Einrichtung, und alle melden sich mit ihrem Konto dort an: Jellyfin und Emby mit Benutzername und Passwort, Jellyfin auch mit Quick Connect.',
        '**Ein Medienserver pro Installation:** Bestehende Installationen bleiben bei Plex, mit allen Nutzern, Wünschen und Einstellungen.',
        '**Raus aus der Beta:** Guiderr 2.0 ist die erste stabile Version.',
      ],
      fr: [
        '**Jellyfin et Emby :** Guiderr fonctionne désormais avec Jellyfin et Emby en plus de Plex. Le premier administrateur choisit le serveur multimédia lors de la configuration, et chacun se connecte avec son compte sur ce serveur : Jellyfin et Emby avec nom d’utilisateur et mot de passe, Jellyfin aussi avec Quick Connect.',
        '**Un serveur multimédia par installation :** Les installations existantes restent sur Plex, avec tous les utilisateurs, souhaits et réglages.',
        '**Sortie de la bêta :** Guiderr 2.0 est la première version stable.',
      ],
      es: [
        '**Jellyfin y Emby:** Guiderr funciona ahora con Jellyfin y Emby además de Plex. El primer administrador elige el servidor multimedia al configurarlo, y todos inician sesión con su cuenta en él: Jellyfin y Emby con usuario y contraseña, y Jellyfin también con Quick Connect.',
        '**Un servidor multimedia por instalación:** Las instalaciones existentes siguen con Plex, con todos los usuarios, solicitudes y ajustes.',
        '**Fuera de la beta:** Guiderr 2.0 es la primera versión estable.',
      ],
      it: [
        '**Jellyfin ed Emby:** Guiderr ora funziona con Jellyfin ed Emby oltre che con Plex. Il primo amministratore sceglie il server multimediale durante la configurazione, e tutti accedono con il proprio account su quel server: Jellyfin ed Emby con nome utente e password, Jellyfin anche con Quick Connect.',
        '**Un server multimediale per installazione:** Le installazioni esistenti restano su Plex, con tutti gli utenti, i desideri e le impostazioni.',
        '**Fuori dalla beta:** Guiderr 2.0 è la prima versione stabile.',
      ],
      pt: [
        '**Jellyfin e Emby:** O Guiderr agora funciona com Jellyfin e Emby, além do Plex. O primeiro administrador escolhe o servidor de mídia na configuração, e todos entram com a conta desse servidor: Jellyfin e Emby com usuário e senha, e o Jellyfin também com Quick Connect.',
        '**Um servidor de mídia por instalação:** As instalações existentes continuam com o Plex, com todos os usuários, pedidos e configurações.',
        '**Fora do beta:** O Guiderr 2.0 é a primeira versão estável.',
      ],
      nl: [
        '**Jellyfin en Emby:** Guiderr werkt nu naast Plex ook met Jellyfin en Emby. De eerste beheerder kiest de mediaserver bij het instellen, en iedereen logt in met zijn account daarop: Jellyfin en Emby met gebruikersnaam en wachtwoord, Jellyfin ook met Quick Connect.',
        '**Eén mediaserver per installatie:** Bestaande installaties blijven op Plex, met alle gebruikers, wensen en instellingen.',
        '**Uit de bèta:** Guiderr 2.0 is de eerste stabiele versie.',
      ],
      pl: [
        '**Jellyfin i Emby:** Guiderr działa teraz także z Jellyfin i Emby, oprócz Plex. Pierwszy administrator wybiera serwer multimediów podczas konfiguracji, a wszyscy logują się kontem z tego serwera: w Jellyfin i Emby nazwą użytkownika i hasłem, w Jellyfin także przez Quick Connect.',
        '**Jeden serwer multimediów na instalację:** Istniejące instalacje zostają przy Plex, ze wszystkimi użytkownikami, prośbami i ustawieniami.',
        '**Koniec bety:** Guiderr 2.0 to pierwsza stabilna wersja.',
      ],
    },
    updates: [
      {
        version: '2.0.2',
        date: '2026-12-08',
        items: {
          no: ['**Filmer som kommer:** En film som er lagt til i Radarr, men ikke lastet ned ennå, står nå som «Kommer til …» i stedet for «Finnes allerede på …».'],
          sv: ['**Filmer som kommer:** En film som lagts till i Radarr men inte laddats ner än visas nu som ”Kommer till …” i stället för ”Finns redan på …”.'],
          da: ['**Film på vej:** En film, der er tilføjet i Radarr, men ikke hentet endnu, står nu som »Kommer til …« i stedet for »Findes allerede på …«.'],
          fi: ['**Tulevat elokuvat:** Elokuva, joka on lisätty Radarriin mutta jota ei ole vielä ladattu, näkyy nyt tilassa ”Tulossa palvelimelle …” eikä ”Löytyy jo palvelimelta …”.'],
          en: ['**Upcoming movies:** A movie that is in Radarr but not downloaded yet now shows “Coming to …” instead of “Already on …”.'],
          de: ['**Kommende Filme:** Ein Film, der in Radarr liegt, aber noch nicht heruntergeladen ist, zeigt jetzt „Kommt auf …“ statt „Schon auf …“.'],
          fr: ['**Films à venir :** un film ajouté à Radarr mais pas encore téléchargé affiche désormais « Bientôt sur … » au lieu de « Déjà sur … ».'],
          es: ['**Próximas películas:** una película que está en Radarr pero aún no se ha descargado ahora muestra «Llegará a …» en lugar de «Ya está en …».'],
          it: ['**Film in arrivo:** un film presente in Radarr ma non ancora scaricato ora mostra «In arrivo su …» invece di «Già su …».'],
          pt: ['**Próximos filmes:** um filme que está no Radarr, mas ainda não foi baixado, agora mostra “Chegando em …” em vez de “Já está em …”.'],
          nl: ['**Komende films:** een film die in Radarr staat maar nog niet is gedownload, toont nu „Komt op …” in plaats van „Staat al op …”.'],
          pl: ['**Nadchodzące filmy:** film dodany do Radarr, ale jeszcze nie pobrany, pokazuje teraz „Wkrótce na …” zamiast „Już jest na …”.'],
        },
      },
    ],
  },
  {
    version: '1.9.0',
    date: '2026-12-06',
    items: {
      no: [
        '**Sju nye språk:** Tysk, fransk, spansk, italiensk, portugisisk (Brasil), nederlandsk og polsk, i hele appen, adminpanelet, meldingene og e-postene. Guiderr har nå 13 språkvalg.',
        '**Engelsk (UK) og engelsk (US):** Engelsk er nå britisk engelsk, med britiske datoer, kinopremierer og strømmetjenester. Velg engelsk (US) for amerikanske.',
        '**Språkvalg i installasjonsskriptet:** Skriptet spør først hvilket språk du vil ha. Det bruker språket selv, og Guiderr starter med det som systemspråk.',
      ],
      sv: [
        '**Sju nya språk:** Tyska, franska, spanska, italienska, portugisiska (Brasilien), nederländska och polska, i hela appen, adminpanelen, meddelandena och e-postmeddelandena. Guiderr har nu 13 språkval.',
        '**Engelska (UK) och engelska (US):** Engelska är nu brittisk engelska, med brittiska datum, biopremiärer och streamingtjänster. Välj engelska (US) för amerikanska.',
        '**Språkval i installationsskriptet:** Skriptet frågar först vilket språk du vill ha. Det använder språket själv, och Guiderr startar med det som systemspråk.',
      ],
      da: [
        '**Syv nye sprog:** Tysk, fransk, spansk, italiensk, portugisisk (Brasilien), nederlandsk og polsk, i hele appen, adminpanelet, beskederne og e-mailene. Guiderr har nu 13 sprogvalg.',
        '**Engelsk (UK) og engelsk (US):** Engelsk er nu britisk engelsk, med britiske datoer, biografpremierer og streamingtjenester. Vælg engelsk (US) for amerikanske.',
        '**Sprogvalg i installationsscriptet:** Scriptet spørger først, hvilket sprog du vil have. Det bruger selv sproget, og Guiderr starter med det som systemsprog.',
      ],
      fi: [
        '**Seitsemän uutta kieltä:** saksa, ranska, espanja, italia, portugali (Brasilia), hollanti ja puola koko sovelluksessa, hallintapaneelissa, viesteissä ja sähköposteissa. Guiderrissa on nyt 13 kielivaihtoehtoa.',
        '**Englanti (UK) ja englanti (US):** Englanti on nyt brittienglantia, ja päivämäärät, elokuvateatterien ensi-illat ja suoratoistopalvelut ovat brittiläisiä. Valitse englanti (US), jos haluat amerikkalaiset.',
        '**Kielivalinta asennusskriptissä:** Skripti kysyy ensin, mitä kieltä haluat. Se käyttää kieltä itse, ja Guiderr käynnistyy se järjestelmän kielenä.',
      ],
      de: [
        '**Sieben neue Sprachen:** Deutsch, Französisch, Spanisch, Italienisch, Portugiesisch (Brasilien), Niederländisch und Polnisch, in der ganzen App, im Adminbereich, in den Meldungen und E-Mails. Guiderr bietet jetzt 13 Sprachen zur Wahl.',
        '**Englisch (UK) und Englisch (US):** Englisch ist jetzt britisches Englisch, mit britischen Datumsangaben, Kinostarts und Streamingdiensten. Wähle Englisch (US) für die amerikanischen.',
        '**Sprachwahl im Installationsskript:** Das Skript fragt zuerst, welche Sprache du möchtest. Es spricht dann selbst diese Sprache, und Guiderr startet mit ihr als Systemsprache.',
      ],
      fr: [
        '**Sept nouvelles langues :** allemand, français, espagnol, italien, portugais (Brésil), néerlandais et polonais, dans toute l’application, le panneau d’administration, les messages et les e-mails. Guiderr propose désormais 13 langues.',
        '**Anglais (UK) et anglais (US) :** L’anglais est désormais l’anglais britannique, avec les dates, les sorties en salle et les services de streaming du Royaume-Uni. Choisissez l’anglais (US) pour ceux des États-Unis.',
        '**Choix de la langue dans le script d’installation :** Le script demande d’abord quelle langue vous voulez. Il l’utilise lui-même, et Guiderr démarre avec elle comme langue du système.',
      ],
      es: [
        '**Siete idiomas nuevos:** alemán, francés, español, italiano, portugués (Brasil), neerlandés y polaco, en toda la aplicación, el panel de administración, los mensajes y los correos. Guiderr ofrece ahora 13 idiomas.',
        '**Inglés (UK) e inglés (US):** El inglés es ahora inglés británico, con fechas, estrenos en cines y servicios de streaming del Reino Unido. Elige inglés (US) para los de Estados Unidos.',
        '**Elección de idioma en el script de instalación:** El script pregunta primero qué idioma quieres. Lo usa él mismo, y Guiderr arranca con él como idioma del sistema.',
      ],
      it: [
        '**Sette nuove lingue:** tedesco, francese, spagnolo, italiano, portoghese (Brasile), olandese e polacco, in tutta l’app, nel pannello di amministrazione, nei messaggi e nelle e-mail. Guiderr offre ora 13 lingue.',
        '**Inglese (UK) e inglese (US):** L’inglese è ora inglese britannico, con date, uscite al cinema e servizi di streaming del Regno Unito. Scegli inglese (US) per quelli americani.',
        '**Scelta della lingua nello script di installazione:** Lo script chiede per prima cosa quale lingua vuoi. La usa lui stesso, e Guiderr parte con quella come lingua di sistema.',
      ],
      pt: [
        '**Sete idiomas novos:** alemão, francês, espanhol, italiano, português (Brasil), holandês e polonês, em todo o app, no painel de administração, nas mensagens e nos e-mails. O Guiderr agora oferece 13 idiomas.',
        '**Inglês (UK) e inglês (US):** O inglês agora é o britânico, com datas, estreias nos cinemas e serviços de streaming do Reino Unido. Escolha inglês (US) para os dos Estados Unidos.',
        '**Escolha de idioma no script de instalação:** O script pergunta primeiro qual idioma você quer. Ele mesmo passa a usá-lo, e o Guiderr começa com ele como idioma do sistema.',
      ],
      nl: [
        '**Zeven nieuwe talen:** Duits, Frans, Spaans, Italiaans, Portugees (Brazilië), Nederlands en Pools, in de hele app, het beheerpaneel, de meldingen en de e-mails. Guiderr heeft nu 13 talen om uit te kiezen.',
        '**Engels (UK) en Engels (US):** Engels is nu Brits Engels, met Britse datums, bioscooppremières en streamingdiensten. Kies Engels (US) voor de Amerikaanse.',
        '**Taalkeuze in het installatiescript:** Het script vraagt eerst welke taal je wilt. Het gebruikt die taal zelf, en Guiderr start met die taal als systeemtaal.',
      ],
      pl: [
        '**Siedem nowych języków:** niemiecki, francuski, hiszpański, włoski, portugalski (Brazylia), niderlandzki i polski – w całej aplikacji, panelu administracyjnym, komunikatach i e-mailach. Guiderr oferuje teraz 13 języków.',
        '**Angielski (UK) i angielski (US):** Angielski to teraz brytyjski angielski, z brytyjskimi datami, premierami kinowymi i serwisami streamingowymi. Wybierz angielski (US), aby mieć amerykańskie.',
        '**Wybór języka w skrypcie instalacyjnym:** Skrypt najpierw pyta, jakiego języka chcesz używać. Sam z niego korzysta, a Guiderr startuje z nim jako językiem systemu.',
      ],
      en: [
        '**Seven new languages:** German, French, Spanish, Italian, Portuguese (Brazil), Dutch and Polish, throughout the app, the admin panel, the messages and the e-mails. Guiderr now has 13 language choices.',
        '**English (UK) and English (US):** English is now British English, with British dates, cinema releases and streaming services. Choose English (US) for the American ones.',
        '**Language choice in the install script:** The script first asks which language you want. It uses that language itself, and Guiderr starts with it as the system language.',
      ],
    },
    updates: [
      {
        version: '1.9.2',
        date: '2026-12-07',
        items: {
          no: ['**Installasjonsskriptet oppdaterer Node.js-installasjoner riktig:** Når skriptet ble kjørt på nytt for å oppdatere, tok det en Node.js-installasjon for en Docker-installasjon. Skriptet er nå testet på ekte Linux-maskiner, Docker og Node.js, med oppdateringer.'],
          sv: ['**Installationsskriptet uppdaterar Node.js-installationer rätt:** När skriptet kördes igen för att uppdatera tog det en Node.js-installation för en Docker-installation. Skriptet är nu testat på riktiga Linux-maskiner, Docker och Node.js, med uppdateringar.'],
          da: ['**Installationsscriptet opdaterer Node.js-installationer korrekt:** Når scriptet blev kørt igen for at opdatere, tog det en Node.js-installation for en Docker-installation. Scriptet er nu testet på rigtige Linux-maskiner, Docker og Node.js, med opdateringer.'],
          fi: ['**Asennusskripti päivittää Node.js-asennukset oikein:** Kun skripti ajettiin uudelleen päivitystä varten, se piti Node.js-asennusta Docker-asennuksena. Skripti on nyt testattu oikeilla Linux-koneilla, Dockerilla ja Node.js:llä, päivityksineen.'],
          de: ['**Das Installationsskript aktualisiert Node.js-Installationen richtig:** Wurde das Skript zum Aktualisieren erneut ausgeführt, hielt es eine Node.js-Installation für eine Docker-Installation. Das Skript ist jetzt auf echten Linux-Rechnern getestet, mit Docker und Node.js, samt Updates.'],
          fr: ['**Le script d’installation met correctement à jour les installations Node.js :** Relancé pour une mise à jour, le script prenait une installation Node.js pour une installation Docker. Le script est maintenant testé sur de vraies machines Linux, avec Docker et Node.js, mises à jour comprises.'],
          es: ['**El script de instalación actualiza bien las instalaciones con Node.js:** Al volver a ejecutarlo para actualizar, el script confundía una instalación con Node.js con una de Docker. Ahora el script está probado en máquinas Linux reales, con Docker y Node.js, actualizaciones incluidas.'],
          it: ['**Lo script di installazione aggiorna correttamente le installazioni Node.js:** Eseguito di nuovo per aggiornare, lo script scambiava un’installazione Node.js per una Docker. Ora lo script è testato su vere macchine Linux, con Docker e Node.js, aggiornamenti compresi.'],
          pt: ['**O script de instalação atualiza corretamente as instalações com Node.js:** Ao ser executado de novo para atualizar, o script confundia uma instalação com Node.js com uma do Docker. Agora o script é testado em máquinas Linux reais, com Docker e Node.js, incluindo atualizações.'],
          nl: ['**Het installatiescript werkt Node.js-installaties goed bij:** Opnieuw uitgevoerd om bij te werken, zag het script een Node.js-installatie aan voor een Docker-installatie. Het script is nu getest op echte Linux-machines, met Docker en Node.js, inclusief updates.'],
          pl: ['**Skrypt instalacyjny poprawnie aktualizuje instalacje Node.js:** Uruchomiony ponownie w celu aktualizacji, skrypt brał instalację Node.js za instalację Dockera. Skrypt jest teraz przetestowany na prawdziwych maszynach z Linuksem, z Dockerem i Node.js, łącznie z aktualizacjami.'],
          en: ['**The install script updates Node.js installs correctly:** Run again to update, the script took a Node.js install for a Docker install. The script is now tested on real Linux machines, with Docker and Node.js, updates included.'],
        },
      },
    ],
  },
  {
    version: '1.8.0',
    date: '2026-12-05',
    items: {
      no: [
        '**Varsel om nye versjoner:** Guiderr sjekker om en ny versjon er ute. Du får et varsel og et banner øverst på siden, og **Adminpanel → Oppdateringer** viser hva som er nytt og hvordan du oppdaterer.',
        '**Oppdater med ett klikk uten Docker:** Installasjoner med installasjonsskriptets Node.js-variant eller `git clone` oppdaterer seg selv: Guiderr henter, bygger og starter på nytt, og siden lastes inn igjen. Feiler noe, settes forrige versjon tilbake.',
        '**Docker:** Kjører du i Docker, viser Guiderr kommandoene for å oppdatere containeren.',
      ],
      sv: [
        '**Avisering om nya versioner:** Guiderr kontrollerar om en ny version är ute. Du får en avisering och en banner högst upp på sidan, och **Adminpanel → Uppdateringar** visar vad som är nytt och hur du uppdaterar.',
        '**Uppdatera med ett klick utan Docker:** Installationer med installationsskriptets Node.js-variant eller `git clone` uppdaterar sig själva: Guiderr hämtar, bygger och startar om, och sidan laddas om. Om något misslyckas återställs föregående version.',
        '**Docker:** Kör du i Docker visar Guiderr kommandona för att uppdatera containern.',
      ],
      da: [
        '**Besked om nye versioner:** Guiderr tjekker, om en ny version er ude. Du får en notifikation og et banner øverst på siden, og **Adminpanel → Opdateringer** viser, hvad der er nyt, og hvordan du opdaterer.',
        '**Opdatér med ét klik uden Docker:** Installationer med installationsscriptets Node.js-variant eller `git clone` opdaterer sig selv: Guiderr henter, bygger og genstarter, og siden genindlæses. Fejler noget, sættes den forrige version tilbage.',
        '**Docker:** Kører du i Docker, viser Guiderr kommandoerne til at opdatere containeren.',
      ],
      fi: [
        '**Ilmoitus uusista versioista:** Guiderr tarkistaa, onko uusi versio julkaistu. Saat ilmoituksen ja bannerin sivun yläreunaan, ja **Hallintapaneeli → Päivitykset** näyttää, mitä uutta on ja miten päivität.',
        '**Päivitä yhdellä napsautuksella ilman Dockeria:** Asennusskriptin Node.js-asennukset ja `git clone` -asennukset päivittävät itsensä: Guiderr hakee, kokoaa ja käynnistyy uudelleen, ja sivu latautuu uudelleen. Jos jokin epäonnistuu, edellinen versio palautetaan.',
        '**Docker:** Jos käytät Dockeria, Guiderr näyttää komennot kontin päivittämiseen.',
      ],
      en: [
        '**Told about new versions:** Guiderr checks whether a new version is out. You get a notification and a banner at the top of the page, and **Admin → Updates** shows what is new and how to update.',
        "**One-click update without Docker:** Installs made with the install script's Node.js option or `git clone` update themselves: Guiderr fetches, builds and restarts, and the page reloads. If something fails, the previous version is put back.",
        '**Docker:** When you run Docker, Guiderr shows the commands to update the container.',
      ],
    },
    updates: [
      {
        version: '1.8.1',
        date: '2026-12-05',
        items: {
          no: ['**Docker-imaget starter igjen:** 1.8.0 stoppet rett etter start i Docker, fordi en fil manglet i imaget. Hvert image startes nå og må svare før det publiseres.'],
          sv: ['**Docker-avbildningen startar igen:** 1.8.0 stannade direkt efter start i Docker, eftersom en fil saknades i avbildningen. Varje avbildning startas nu och måste svara innan den publiceras.'],
          da: ['**Docker-imaget starter igen:** 1.8.0 stoppede lige efter start i Docker, fordi en fil manglede i imaget. Hvert image startes nu og skal svare, før det udgives.'],
          fi: ['**Docker-levykuva käynnistyy taas:** 1.8.0 pysähtyi heti käynnistyksen jälkeen Dockerissa, koska levykuvasta puuttui tiedosto. Jokainen levykuva käynnistetään nyt ja sen on vastattava ennen julkaisua.'],
          en: ['**The Docker image starts again:** 1.8.0 stopped right after starting in Docker, because a file was missing from the image. Every image is now started and must answer before it is published.'],
        },
      },
    ],
  },
  {
    version: '1.7.0',
    date: '2026-12-05',
    items: {
      no: [
        '**Angre et ønske:** Brukere kan angre et ønske de har fått oppfylt og be om at det slettes, med en frivillig årsak. Du får e-post og varsel, og angringen venter under **Brukerønsker**.',
        '**Slett eller behold:** Før du bestemmer deg, ser du nøyaktig hva som blir slettet. **Slett** fjerner filmen, eller de ønskede sesongene av en serie, med filene fra Sonarr/Radarr, og Plex skanner biblioteket etterpå. Det andre brukere har ønsket, blir liggende. **Behold** lar alt være som det er.',
        'Brukeren får avgjørelsen på e-post og i appen, med svaret ditt hvis du skrev ett. Tre nye e-postmaler og makroen `<svar>` (`<answer>`).',
        '**Nyheter etter oppdateringer:** Nyheter i patchversjoner (1.5.1–1.5.5) kom ikke opp i dette vinduet. Nå vises alt som er nytt siden du sist var innom.',
      ],
      sv: [
        '**Ångra ett önskemål:** Användare kan ångra ett önskemål de har fått uppfyllt och be att det tas bort, med en valfri orsak. Du får e-post och avisering, och ångern väntar under **Användarönskemål**.',
        '**Ta bort eller behåll:** Innan du bestämmer dig ser du exakt vad som tas bort. **Ta bort** tar bort filmen, eller de önskade säsongerna av en serie, med filerna från Sonarr/Radarr, och Plex skannar biblioteket efteråt. Det andra användare har önskat ligger kvar. **Behåll** låter allt vara som det är.',
        'Användaren får beslutet via e-post och i appen, med ditt svar om du skrev ett. Tre nya e-postmallar och makrot `<answer>`.',
        '**Nyheter efter uppdateringar:** Nyheter i patchversioner (1.5.1–1.5.5) visades inte i det här fönstret. Nu visas allt som är nytt sedan du var inne senast.',
      ],
      da: [
        '**Fortryd et ønske:** Brugere kan fortryde et ønske, de har fået opfyldt, og bede om, at det slettes, med en valgfri årsag. Du får e-mail og notifikation, og fortrydelsen venter under **Brugerønsker**.',
        '**Slet eller behold:** Før du beslutter dig, ser du præcis, hvad der bliver slettet. **Slet** fjerner filmen, eller de ønskede sæsoner af en serie, med filerne fra Sonarr/Radarr, og Plex scanner biblioteket bagefter. Det, andre brugere har ønsket, bliver liggende. **Behold** lader alt være, som det er.',
        'Brugeren får beslutningen på e-mail og i appen, med dit svar, hvis du skrev et. Tre nye e-mailskabeloner og makroen `<answer>`.',
        '**Nyheder efter opdateringer:** Nyheder i patchversioner (1.5.1–1.5.5) kom ikke frem i dette vindue. Nu vises alt, der er nyt, siden du sidst var inde.',
      ],
      fi: [
        '**Peru toive:** Käyttäjät voivat perua toteutuneen toiveen ja pyytää sen poistamista, valinnaisen syyn kera. Saat sähköpostin ja ilmoituksen, ja pyyntö odottaa kohdassa **Käyttäjien toiveet**.',
        '**Poista tai säilytä:** Ennen päätöstä näet tarkalleen, mitä poistettaisiin. **Poista** poistaa elokuvan tai sarjan toivotut kaudet tiedostoineen Sonarrista/Radarrista, ja Plex tarkistaa kirjaston sen jälkeen. Muiden käyttäjien toivomat jäävät. **Säilytä** jättää kaiken ennalleen.',
        'Käyttäjä saa päätöksen sähköpostilla ja sovelluksessa, vastauksesi kera, jos kirjoitit sellaisen. Kolme uutta sähköpostipohjaa ja makro `<answer>`.',
        '**Uutiset päivitysten jälkeen:** Korjausversioiden (1.5.1–1.5.5) uutiset eivät näkyneet tässä ikkunassa. Nyt näytetään kaikki, mikä on uutta edellisen käyntisi jälkeen.',
      ],
      en: [
        '**Regret a wish:** Users can regret a wish they got and ask for it to be deleted, with an optional reason. You get an e-mail and a notification, and the regret waits under **User wishes**.',
        '**Delete or keep:** Before you decide, you see exactly what would be deleted. **Delete** removes the movie, or the wished seasons of a series, with their files from Sonarr/Radarr, and Plex scans the library afterwards. What other users wished for stays. **Keep** leaves everything as it is.',
        'The user gets the decision by e-mail and in the app, with your answer if you wrote one. Three new e-mail templates and the macro `<answer>`.',
        '**News after updates:** News in patch releases (1.5.1–1.5.5) did not show up in this window. Everything that is new since your last visit is now shown.',
      ],
    },
  },
  {
    version: '1.6.0',
    date: '2026-12-05',
    items: {
      no: [
        '**Årsak ved avslag:** Når du avslår et ønske, kan du skrive hvorfor. Feltet er frivillig, og brukeren ser årsaken på ønsket sitt.',
        '**Varsel ved avslag:** Brukeren får nå et varsel i appen når et ønske blir avslått, med årsaken hvis du skrev en.',
        'Ny e-postmakro `<årsak>` (`<reason>`). Standardmalen «Ønske avslått» viser årsaken når det finnes en.',
      ],
      sv: [
        '**Orsak vid avslag:** När du avslår ett önskemål kan du skriva varför. Fältet är valfritt, och användaren ser orsaken på sitt önskemål.',
        '**Avisering vid avslag:** Användaren får nu en avisering i appen när ett önskemål avslås, med orsaken om du skrev en.',
        'Nytt e-postmakro `<reason>`. Standardmallen ”Önskemål avslaget” visar orsaken när det finns en.',
      ],
      da: [
        '**Årsag ved afvisning:** Når du afviser et ønske, kan du skrive hvorfor. Feltet er valgfrit, og brugeren ser årsagen på sit ønske.',
        '**Notifikation ved afvisning:** Brugeren får nu en notifikation i appen, når et ønske afvises, med årsagen, hvis du skrev en.',
        'Ny e-mailmakro `<reason>`. Standardskabelonen »Ønske afvist« viser årsagen, når der er en.',
      ],
      fi: [
        '**Syy hylkäykselle:** Kun hylkäät toiveen, voit kirjoittaa syyn. Kenttä on valinnainen, ja käyttäjä näkee syyn toiveessaan.',
        '**Ilmoitus hylkäyksestä:** Käyttäjä saa nyt sovelluksessa ilmoituksen, kun toive hylätään, ja syyn, jos kirjoitit sellaisen.',
        'Uusi sähköpostimakro `<reason>`. Oletuspohja ”Toive hylätty” näyttää syyn, kun sellainen on.',
      ],
      en: [
        '**Reason when declining:** When you decline a wish, you can write why. The field is optional, and the user sees the reason on their wish.',
        '**Notification when declined:** The user now gets a notification in the app when a wish is declined, with the reason if you wrote one.',
        'New e-mail macro `<reason>`. The default "Wish declined" template shows the reason when there is one.',
      ],
    },
  },
  {
    version: '1.5.0',
    date: '2026-12-04',
    items: {
      no: [
        '**Trykk på et ønske** for å se plakat, handling, sjanger og vurdering, og hvem som ønsket det. Godkjenn eller avslå i samme vindu, med kvalitetsprofil, mappe og tagger.',
        '**Sesonger i ønsket:** For serier vises hvilke sesonger som er ønsket, ikke ønsket, på serveren eller i et annet ønske. Du kan legge til eller ta bort sesonger før du godkjenner.',
        '**Ønskede sesonger lastes ned:** Nye serier i Sonarr fikk alle sesonger avhuket. Nå merkes de ønskede sesongene og episodene for nedlasting, og Guiderr sjekker etterpå at det holder.',
        'Finnes tittelen allerede i Sonarr/Radarr, vises profilen den har nå, og velger du en annen, endres den.',
      ],
      sv: [
        '**Klicka på ett önskemål** för att se affisch, handling, genre och betyg, och vem som önskade det. Godkänn eller avslå i samma fönster, med kvalitetsprofil, mapp och taggar.',
        '**Säsonger i önskemålet:** För serier visas vilka säsonger som är önskade, inte önskade, på servern eller i ett annat önskemål. Du kan lägga till eller ta bort säsonger innan du godkänner.',
        '**Önskade säsonger laddas ner:** Nya serier i Sonarr fick alla säsonger avbockade. Nu markeras de önskade säsongerna och avsnitten för nedladdning, och Guiderr kontrollerar efteråt att det håller.',
        'Finns titeln redan i Sonarr/Radarr visas profilen den har nu, och väljer du en annan ändras den.',
      ],
      da: [
        '**Klik på et ønske** for at se plakat, handling, genre og bedømmelse, og hvem der ønskede det. Godkend eller afvis i samme vindue, med kvalitetsprofil, mappe og tags.',
        '**Sæsoner i ønsket:** For serier vises, hvilke sæsoner der er ønsket, ikke ønsket, på serveren eller i et andet ønske. Du kan tilføje eller fjerne sæsoner, før du godkender.',
        '**Ønskede sæsoner downloades:** Nye serier i Sonarr fik alle sæsoner fravalgt. Nu markeres de ønskede sæsoner og afsnit til download, og Guiderr tjekker bagefter, at det holder.',
        'Findes titlen allerede i Sonarr/Radarr, vises den profil, den har nu, og vælger du en anden, ændres den.',
      ],
      fi: [
        '**Napauta toivetta** nähdäksesi julisteen, juonen, lajityypin ja arvion sekä sen, kuka toivoi. Hyväksy tai hylkää samassa ikkunassa ja valitse laatuprofiili, kansio ja tunnisteet.',
        '**Toiveen tuotantokaudet:** Sarjoista näytetään, mitkä kaudet on toivottu, mitä ei, mitkä ovat palvelimella ja mitkä toisessa toiveessa. Voit lisätä tai poistaa kausia ennen hyväksymistä.',
        '**Toivotut kaudet ladataan:** Uusien sarjojen kaikki kaudet jäivät Sonarrissa valitsematta. Nyt toivotut kaudet ja jaksot merkitään ladattaviksi, ja Guiderr tarkistaa jälkikäteen, että merkintä pysyy.',
        'Jos nimike on jo Sonarrissa/Radarrissa, sen nykyinen profiili näytetään, ja jos valitset toisen, se vaihdetaan.',
      ],
      en: [
        '**Click a wish** to see the poster, overview, genre and rating, and who wished for it. Approve or decline in the same window, with quality profile, folder and tags.',
        '**Seasons in the wish:** For series you see which seasons were wished for, not wished for, are on the server or are in another wish. You can add or leave out seasons before approving.',
        '**Wished seasons are downloaded:** New series in Sonarr had every season unmonitored. The wished seasons and their episodes are now monitored, and Guiderr checks afterwards that they stay that way.',
        'If the title is already in Sonarr/Radarr, its current profile is shown, and picking another one changes it.',
      ],
    },
    updates: [
      {
        version: '1.5.1',
        date: '2026-12-04',
        items: {
          no: [
            '**Reparer sesonger i Sonarr:** Serier som ble lagt til før 1.5.0 kan ha alle sesonger avhuket. Under **Adminpanel → Integrasjoner** finner Guiderr ønskede sesonger som mangler episoder og ikke er merket, og merker dem og søker etter dem med ett trykk.',
          ],
          sv: [
            '**Reparera säsonger i Sonarr:** Serier som lades till före 1.5.0 kan ha alla säsonger avbockade. Under **Adminpanel → Integrationer** hittar Guiderr önskade säsonger som saknar avsnitt och inte är markerade, och markerar och söker efter dem med ett klick.',
          ],
          da: [
            '**Reparér sæsoner i Sonarr:** Serier, der blev tilføjet før 1.5.0, kan have alle sæsoner fravalgt. Under **Adminpanel → Integrationer** finder Guiderr ønskede sæsoner, der mangler afsnit og ikke er markeret, og markerer og søger efter dem med ét klik.',
          ],
          fi: [
            '**Korjaa tuotantokaudet Sonarrissa:** Ennen versiota 1.5.0 lisätyissä sarjoissa kaikki kaudet saattavat olla valitsematta. **Hallintapaneeli → Integraatiot** -kohdassa Guiderr löytää toivotut kaudet, joista puuttuu jaksoja ja joita ei ole merkitty, ja merkitsee ja hakee ne yhdellä napautuksella.',
          ],
          en: [
            '**Repair seasons in Sonarr:** Series added before 1.5.0 can have every season unchecked. Under **Admin → Integrations**, Guiderr finds wished seasons that miss episodes and are not marked, and marks and searches for them with one click.',
          ],
        },
      },
      {
        version: '1.5.2',
        date: '2026-12-04',
        items: {
          no: [
            'Importen fra Seerr tåler adresser med `/api/v1` eller en sidesti bak, og forklarer hva som er galt når adressen svarer med en nettside i stedet for Seerr. Feil fra Seerr kommer nå fram også bak en proxy, og får ikke Guiderr kontakt med Seerr, står det hvorfor.',
          ],
          sv: [
            'Importen från Seerr klarar adresser med `/api/v1` eller en sidsökväg efter, och förklarar vad som är fel när adressen svarar med en webbsida i stället för Seerr. Fel från Seerr når nu fram även bakom en proxy, och får Guiderr ingen kontakt med Seerr står det varför.',
          ],
          da: [
            'Importen fra Seerr tåler adresser med `/api/v1` eller en sidesti bagved og forklarer, hvad der er galt, når adressen svarer med en webside i stedet for Seerr. Fejl fra Seerr når nu frem også bag en proxy, og får Guiderr ikke kontakt med Seerr, står der hvorfor.',
          ],
          fi: [
            'Tuonti Seerristä hyväksyy osoitteet, joiden perässä on `/api/v1` tai sivupolku, ja kertoo, mikä on vialla, kun osoite vastaa verkkosivulla eikä Seerrillä. Seerrin virheet näkyvät nyt myös välityspalvelimen takana, ja jos Guiderr ei saa yhteyttä Seerriin, syy kerrotaan.',
          ],
          en: [
            'The import from Seerr accepts addresses with `/api/v1` or a page path after them, and explains what is wrong when the address answers with a web page instead of Seerr. Errors from Seerr now get through a proxy too, and when Guiderr cannot reach Seerr it says why.',
          ],
        },
      },
      {
        version: '1.5.3',
        date: '2026-12-04',
        items: {
          no: [
            'Får ikke Guiderr kontakt med Plex, Sonarr, Radarr eller TMDB, står det nå hvorfor og hvor, f.eks. `fetch failed (ENOTFOUND, sonarr:8989)` i stedet for bare «fetch failed».',
          ],
          sv: [
            'Får Guiderr ingen kontakt med Plex, Sonarr, Radarr eller TMDB står det nu varför och var, t.ex. `fetch failed (ENOTFOUND, sonarr:8989)` i stället för bara ”fetch failed”.',
          ],
          da: [
            'Får Guiderr ikke kontakt med Plex, Sonarr, Radarr eller TMDB, står der nu hvorfor og hvor, f.eks. `fetch failed (ENOTFOUND, sonarr:8989)` i stedet for bare »fetch failed«.',
          ],
          fi: [
            'Jos Guiderr ei saa yhteyttä Plexiin, Sonarriin, Radarriin tai TMDB:hen, syy ja osoite kerrotaan nyt, esim. `fetch failed (ENOTFOUND, sonarr:8989)` pelkän ”fetch failed” sijaan.',
          ],
          en: [
            'When Guiderr cannot reach Plex, Sonarr, Radarr or TMDB, it now says why and where, such as `fetch failed (ENOTFOUND, sonarr:8989)` instead of just "fetch failed".',
          ],
        },
      },
      {
        version: '1.5.4',
        date: '2026-12-04',
        items: {
          no: [
            '**Seerr-importen finner Seerr selv:** Guiderr vet om den kjører i Docker. Når adressen ikke når Seerr derfra, for eksempel `localhost` inne i en container, prøves Docker-verten og de vanlige containernavnene, og du får se hvor Seerr ble funnet.',
          ],
          sv: [
            '**Seerr-importen hittar Seerr själv:** Guiderr vet om den körs i Docker. När adressen inte når Seerr därifrån, till exempel `localhost` inne i en container, prövas Docker-värden och de vanliga containernamnen, och du får se var Seerr hittades.',
          ],
          da: [
            '**Seerr-importen finder selv Seerr:** Guiderr ved, om den kører i Docker. Når adressen ikke når Seerr derfra, for eksempel `localhost` inde i en container, prøves Docker-værten og de almindelige containernavne, og du får at se, hvor Seerr blev fundet.',
          ],
          fi: [
            '**Seerr-tuonti löytää Seerrin itse:** Guiderr tietää, toimiiko se Dockerissa. Jos osoite ei tavoita Seerriä sieltä, esimerkiksi `localhost` kontin sisällä, kokeillaan Docker-isäntää ja tavallisia konttinimiä, ja näet, mistä Seerr löytyi.',
          ],
          en: [
            '**The Seerr import finds Seerr by itself:** Guiderr knows whether it runs in Docker. When the address does not reach Seerr from there, such as `localhost` inside a container, it tries the Docker host and the usual container names and shows where Seerr was found.',
          ],
        },
      },
      {
        version: '1.5.5',
        date: '2026-12-04',
        items: {
          no: [
            '**Sonarr og Radarr finnes også selv:** Når adressen ikke når dem fra der Guiderr kjører, for eksempel `localhost` i Docker eller et containernavn i et annet nettverk, prøves Docker-verten og de vanlige containernavnene. API-nøkkelen sikrer at riktig instans blir valgt, og tilkoblingstesten viser hvor den ble funnet.',
          ],
          sv: [
            '**Sonarr och Radarr hittas också av sig själva:** När adressen inte når dem från där Guiderr körs, till exempel `localhost` i Docker eller ett containernamn i ett annat nätverk, prövas Docker-värden och de vanliga containernamnen. API-nyckeln ser till att rätt instans väljs, och anslutningstestet visar var den hittades.',
          ],
          da: [
            '**Sonarr og Radarr findes også af sig selv:** Når adressen ikke når dem fra der, hvor Guiderr kører, for eksempel `localhost` i Docker eller et containernavn i et andet netværk, prøves Docker-værten og de almindelige containernavne. API-nøglen sikrer, at den rigtige instans vælges, og forbindelsestesten viser, hvor den blev fundet.',
          ],
          fi: [
            '**Myös Sonarr ja Radarr löytyvät itse:** Jos osoite ei tavoita niitä sieltä, missä Guiderr toimii, esimerkiksi `localhost` Dockerissa tai konttinimi toisessa verkossa, kokeillaan Docker-isäntää ja tavallisia konttinimiä. API-avain varmistaa, että oikea instanssi valitaan, ja yhteystesti näyttää, mistä se löytyi.',
          ],
          en: [
            '**Sonarr and Radarr are found by themselves too:** When the address does not reach them from where Guiderr runs, such as `localhost` in Docker or a container name on another network, the Docker host and the usual container names are tried. The API key makes sure the right instance is picked, and the connection test shows where it was found.',
          ],
        },
      },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-12-04',
    items: {
      no: [
        '**Importer fra Seerr:** Hent brukere og ønskene de har sendt tidligere fra Overseerr, Jellyseerr eller Seerr, så de ser hva de har ønsket seg. Importer alle eller velg enkeltbrukere under **Adminpanel → Plex-brukere**.',
      ],
      sv: [
        '**Importera från Seerr:** Hämta användare och önskemålen de har skickat tidigare från Overseerr, Jellyseerr eller Seerr, så att de ser vad de har önskat sig. Importera alla eller välj enskilda användare under **Adminpanel → Plex-användare**.',
      ],
      da: [
        '**Importér fra Seerr:** Hent brugere og de ønsker, de har sendt tidligere, fra Overseerr, Jellyseerr eller Seerr, så de kan se, hvad de har ønsket sig. Importér alle eller vælg enkelte brugere under **Adminpanel → Plex-brugere**.',
      ],
      fi: [
        '**Tuo Seerristä:** Tuo käyttäjät ja heidän aiemmat pyyntönsä Overseerristä, Jellyseerristä tai Seerristä, jotta he näkevät, mitä ovat toivoneet. Tuo kaikki tai valitse yksittäiset käyttäjät kohdassa **Hallintapaneeli → Plex-käyttäjät**.',
      ],
      en: [
        '**Import from Seerr:** Bring users and the requests they made earlier over from Overseerr, Jellyseerr or Seerr, so they can see what they have wished for. Import everyone or pick single users under **Admin → Plex Users**.',
      ],
    },
  },
  {
    version: '1.3.0',
    date: '2026-12-03',
    items: {
      no: [
        '**Nytt navn og ny logo: Guiderr.** Docker-imaget er **ghcr.io/emigrante/guiderr:latest**.',
        '**Brukerønsker:** Et eget menypunkt for admin med ønskene fra de andre brukerne. Et merke viser hvor mange som venter på deg. Under **Mine ønsker** ligger nå bare dine egne.',
        '**Topplister under Legg til ønske:** Trender nå, Mest populære, Best vurdert, På kino nå, Mest sett på kino og Går på TV nå.',
        '**Strømmetjenester og sjangre:** Filtrer på Netflix, HBO Max, Disney+, NRK TV, TV 2 Play og flere, og på 22 sjangre som action, drama, reality og anime.',
        '**Nordisk** følger språket ditt: norske, svenske og danske titler på norsk, svensk og dansk, og finske og svenske titler på finsk.',
        '**Trakt (valgfritt):** Legg inn en gratis Trakt Client ID i Adminpanelet for å få listene **Mest sett** og **Mest lastet ned**.',
        '**Installasjonsskript for Linux:** finner distribusjonen selv, installerer med Docker eller Node.js og kan sette opp Nginx, Apache eller Caddy med HTTPS. Se README.',
        'Ønsker, merker og varsler oppdateres av seg selv hvert minutt.',
      ],
      sv: [
        '**Nytt namn och ny logotyp: Guiderr.** Docker-avbilden är **ghcr.io/emigrante/guiderr:latest**.',
        '**Användarnas önskemål:** En egen menypunkt för admin med de andra användarnas önskemål. En bricka visar hur många som väntar på dig. Under **Mina önskemål** finns nu bara dina egna.',
        '**Topplistor under Lägg till önskemål:** Trendar nu, Mest populära, Bäst betyg, På bio nu, Mest sedda på bio och Går på tv nu.',
        '**Streamingtjänster och genrer:** Filtrera på Netflix, HBO Max, Disney+, SVT Play, TV4 Play med flera, och på 22 genrer som action, drama, reality och anime.',
        '**Nordiskt** följer ditt språk: norska, svenska och danska titlar på norska, svenska och danska, och finska och svenska titlar på finska.',
        '**Trakt (valfritt):** Lägg in ett gratis Trakt Client ID i Adminpanelen för att få listorna **Mest sedda** och **Mest nedladdade**.',
        '**Installationsskript för Linux:** hittar distributionen själv, installerar med Docker eller Node.js och kan ställa in Nginx, Apache eller Caddy med HTTPS. Se README.',
        'Önskemål, brickor och aviseringar uppdateras av sig själva varje minut.',
      ],
      da: [
        '**Nyt navn og nyt logo: Guiderr.** Docker-imaget er **ghcr.io/emigrante/guiderr:latest**.',
        '**Brugerønsker:** Et særskilt menupunkt for admin med de andre brugeres ønsker. Et mærke viser, hvor mange der venter på dig. Under **Mine ønsker** ligger nu kun dine egne.',
        '**Toplister under Tilføj ønske:** Trender nu, Mest populære, Bedst bedømt, I biografen nu, Mest sete i biografen og Kører på tv nu.',
        '**Streamingtjenester og genrer:** Filtrér på Netflix, HBO Max, Disney+, DRTV og flere, og på 22 genrer som action, drama, reality og anime.',
        '**Nordisk** følger dit sprog: norske, svenske og danske titler på norsk, svensk og dansk, og finske og svenske titler på finsk.',
        '**Trakt (valgfrit):** Indsæt et gratis Trakt Client ID i Adminpanelet for at få listerne **Mest sete** og **Mest downloadede**.',
        '**Installationsscript til Linux:** finder selv distributionen, installerer med Docker eller Node.js og kan sætte Nginx, Apache eller Caddy op med HTTPS. Se README.',
        'Ønsker, mærker og notifikationer opdateres af sig selv hvert minut.',
      ],
      fi: [
        '**Uusi nimi ja uusi logo: Guiderr.** Docker-levykuva on **ghcr.io/emigrante/guiderr:latest**.',
        '**Käyttäjien toiveet:** Oma valikkokohta ylläpitäjälle muiden käyttäjien toiveista. Merkki näyttää, montako toivetta odottaa sinua. **Omat toiveet** -kohdassa ovat nyt vain omasi.',
        '**Listat Lisää toive -sivulla:** Nyt pinnalla, Suosituimmat, Parhaiksi arvioidut, Elokuvateattereissa nyt, Katsotuimmat elokuvateattereissa ja Nyt televisiossa.',
        '**Suoratoistopalvelut ja lajityypit:** Rajaa Netflixin, HBO Maxin, Disney+:n, Yle Areenan ja muiden mukaan sekä 22 lajityypin, kuten toiminnan, draaman, tosi-tv:n ja animen, mukaan.',
        '**Suomi ja Ruotsi** -teema näyttää suomalaiset ja ruotsalaiset nimikkeet. Norjaksi, ruotsiksi ja tanskaksi teema näyttää skandinaaviset nimikkeet.',
        '**Trakt (valinnainen):** Lisää ilmainen Traktin Client ID hallintapaneelissa, niin saat listat **Katsotuimmat** ja **Ladatuimmat**.',
        '**Asennusskripti Linuxille:** tunnistaa jakelun itse, asentaa Dockerilla tai Node.js:llä ja voi määrittää Nginxin, Apachen tai Caddyn HTTPS:llä. Katso README.',
        'Toiveet, merkit ja ilmoitukset päivittyvät itsestään minuutin välein.',
      ],
      en: [
        '**New name and new logo: Guiderr.** The Docker image is **ghcr.io/emigrante/guiderr:latest**.',
        '**User wishes:** A menu item of its own for the admin with the other users\' wishes. A badge shows how many are waiting for you. **My wishes** now holds only your own.',
        '**Top lists on Add a wish:** Trending, Most popular, Top rated, In cinemas now, Box office hits and On TV now.',
        '**Streaming services and genres:** Filter on Netflix, HBO Max, Disney+, Prime Video and more, and on 22 genres such as action, drama, reality and anime.',
        '**Nordic** follows your language: Norwegian, Swedish and Danish titles in those languages, Finnish and Swedish titles in Finnish.',
        '**Trakt (optional):** Add a free Trakt Client ID in the admin panel to get the lists **Most watched** and **Most downloaded**.',
        '**Install script for Linux:** detects the distribution, installs with Docker or Node.js, and can set up Nginx, Apache or Caddy with HTTPS. See the README.',
        'Wishes, badges and notifications refresh by themselves every minute.',
      ],
    },
  },
];

/** Every release with news (x.y.0 entries and their patch releases), newest first. */
export function changelogSections(): ChangelogSection[] {
  return CHANGELOG.flatMap((e) => [...(e.updates || []), e]).sort((a, b) => compareVersions(b.version, a.version));
}

const seriesOf = (version: string) => version.split('.').slice(0, 2).join('.');

/**
 * News the admin has not seen, newest first: releases up to the running version that are newer than the version
 * they last saw. An admin who has never seen the window gets the newest x.y series only, not the whole history.
 */
export function unseenChangelog(appVersion: string, seen: string | null | undefined): ChangelogSection[] {
  const released = changelogSections().filter((s) => !appVersion || compareVersions(s.version, appVersion) <= 0);
  if (!seen) return released.filter((s) => released.length > 0 && seriesOf(s.version) === seriesOf(released[0].version));
  return released.filter((s) => compareVersions(s.version, seen) > 0);
}
