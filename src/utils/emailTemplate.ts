import type { EmailEvent, EmailTemplate, LanguageCode, MediaRequest, QuotaPeriod } from '../types';
import { LOCALES, textLanguage, type TextLanguage } from '../i18n/languages.ts';

/**
 * E-mail templates use macros written as <name>, e.g. <username>. Every macro has an English name and a
 * Norwegian one (<brukernavn>); both work in every template, so templates from older versions keep working.
 * Conditional blocks:
 *   <if:next_episode>…</if>          kept only when the macro has a value   (Norwegian: <hvis:…>…</hvis>)
 *   <ifnot:next_episode>…</ifnot>    kept only when the macro is empty      (Norwegian: <hvisikke:…>…</hvisikke>)
 * Unknown <tags> are left untouched.
 *
 * Shared by the server (sending) and the admin panel (editor and preview).
 */

type Texts = Record<TextLanguage, string>;

export interface MacroInfo {
  /** English name, also the key in the values map. */
  name: string;
  /** Norwegian name. */
  no: string;
  description: Texts;
}

/** What <logo> renders to before the HTML step turns it into an image (and the text part drops it). */
export const LOGO_TOKEN = '[[logo]]';
/** Same for <cover>, the poster of the title. */
export const COVER_TOKEN = '[[cover]]';

export const EMAIL_MACROS: MacroInfo[] = [
  {
    name: 'logo',
    no: 'logo',
    description: {
      en: 'The e-mail logo as an image (from Logo & Palette). Only shown in the HTML part',
      no: 'E-postlogoen som bilde (fra Logo & Fargepalett). Vises bare i HTML-delen',
      sv: 'E-postlogotypen som bild (från Logo & Färgpalett). Visas bara i HTML-delen',
      da: 'E-mail-logoet som billede (fra Logo & Farvepalet). Vises kun i HTML-delen',
      fi: 'Sähköpostin logo kuvana (Logo & väripaletti). Näkyy vain HTML-osassa',
      de: 'Das E-Mail-Logo als Bild (aus Logo & Farben). Nur im HTML-Teil sichtbar',
      fr: 'Le logo d’e-mail en image (depuis Logo et palette). Visible uniquement dans la partie HTML',
      es: 'El logo de correo como imagen (de Logo y paleta). Solo se ve en la parte HTML',
      it: 'Il logo e-mail come immagine (da Logo e colori). Visibile solo nella parte HTML',
      pt: 'O logo de e-mail como imagem (de Logo e paleta). Só aparece na parte HTML',
      nl: 'Het e-maillogo als afbeelding (uit Logo & kleuren). Alleen zichtbaar in het HTML-deel',
      pl: 'Logo e-mail jako obraz (z Logo i kolory). Widoczne tylko w części HTML',
    },
  },
  {
    name: 'cover',
    no: 'cover',
    description: {
      en: 'The poster of the title as an image. Only shown in the HTML part',
      no: 'Plakaten til tittelen som bilde. Vises bare i HTML-delen',
      sv: 'Titelns affisch som bild. Visas bara i HTML-delen',
      da: 'Titlens plakat som billede. Vises kun i HTML-delen',
      fi: 'Nimikkeen juliste kuvana. Näkyy vain HTML-osassa',
      de: 'Das Poster des Titels als Bild. Nur im HTML-Teil sichtbar',
      fr: 'L’affiche du titre en image. Visible uniquement dans la partie HTML',
      es: 'El póster del título como imagen. Solo se ve en la parte HTML',
      it: 'Il poster del titolo come immagine. Visibile solo nella parte HTML',
      pt: 'O pôster do título como imagem. Só aparece na parte HTML',
      nl: 'De poster van de titel als afbeelding. Alleen zichtbaar in het HTML-deel',
      pl: 'Plakat tytułu jako obraz. Widoczny tylko w części HTML',
    },
  },
  {
    name: 'username',
    no: 'brukernavn',
    description: {
      en: 'Username of the person who made the wish',
      no: 'Brukernavnet til den som ønsket',
      sv: 'Användarnamnet för den som önskade',
      da: 'Brugernavnet på den, der ønskede',
      fi: 'Toiveen tehneen käyttäjänimi',
      de: 'Benutzername der Person, die sich das gewünscht hat',
      fr: 'Nom d’utilisateur de la personne qui a fait le souhait',
      es: 'Usuario de quien hizo la solicitud',
      it: 'Nome utente di chi ha fatto la richiesta',
      pt: 'Usuário de quem fez o pedido',
      nl: 'Gebruikersnaam van wie de wens deed',
      pl: 'Nazwa użytkownika osoby, która wysłała prośbę',
    },
  },
  {
    name: 'email',
    no: 'epost',
    description: {
      en: 'E-mail address of the person who made the wish',
      no: 'E-postadressen til den som ønsket',
      sv: 'E-postadressen till den som önskade',
      da: 'E-mailadressen på den, der ønskede',
      fi: 'Toiveen tehneen sähköpostiosoite',
      de: 'E-Mail-Adresse der Person, die sich das gewünscht hat',
      fr: 'Adresse e-mail de la personne qui a fait le souhait',
      es: 'Dirección de correo de quien hizo la solicitud',
      it: 'Indirizzo e-mail di chi ha fatto la richiesta',
      pt: 'Endereço de e-mail de quem fez o pedido',
      nl: 'E-mailadres van wie de wens deed',
      pl: 'Adres e-mail osoby, która wysłała prośbę',
    },
  },
  {
    name: 'title',
    no: 'tittel',
    description: {
      en: 'Title in the system language',
      no: 'Tittel på valgt systemspråk',
      sv: 'Titel på systemspråket',
      da: 'Titel på systemsproget',
      fi: 'Nimi järjestelmän kielellä',
      de: 'Titel in der Systemsprache',
      fr: 'Titre dans la langue du système',
      es: 'Título en el idioma del sistema',
      it: 'Titolo nella lingua di sistema',
      pt: 'Título no idioma do sistema',
      nl: 'Titel in de systeemtaal',
      pl: 'Tytuł w języku systemu',
    },
  },
  {
    name: 'original_title',
    no: 'originaltittel',
    description: {
      en: 'Original title',
      no: 'Originaltittel',
      sv: 'Originaltitel',
      da: 'Originaltitel',
      fi: 'Alkuperäinen nimi',
      de: 'Originaltitel',
      fr: 'Titre original',
      es: 'Título original',
      it: 'Titolo originale',
      pt: 'Título original',
      nl: 'Oorspronkelijke titel',
      pl: 'Tytuł oryginalny',
    },
  },
  {
    name: 'type',
    no: 'type',
    description: {
      en: 'movie or series',
      no: 'film eller serie',
      sv: 'film eller serie',
      da: 'film eller serie',
      fi: 'elokuva tai sarja',
      de: 'Film oder Serie',
      fr: 'film ou série',
      es: 'película o serie',
      it: 'film o serie',
      pt: 'filme ou série',
      nl: 'film of serie',
      pl: 'film lub serial',
    },
  },
  {
    name: 'year',
    no: 'år',
    description: {
      en: 'Release year',
      no: 'Utgivelsesår',
      sv: 'Utgivningsår',
      da: 'Udgivelsesår',
      fi: 'Julkaisuvuosi',
      de: 'Erscheinungsjahr',
      fr: 'Année de sortie',
      es: 'Año de estreno',
      it: 'Anno di uscita',
      pt: 'Ano de lançamento',
      nl: 'Jaar van uitgave',
      pl: 'Rok premiery',
    },
  },
  {
    name: 'release_date',
    no: 'utgivelsesdato',
    description: {
      en: 'Release date (movie) or premiere date (series)',
      no: 'Utgivelsesdato (film) eller premieredato (serie)',
      sv: 'Releasedatum (film) eller premiärdatum (serie)',
      da: 'Udgivelsesdato (film) eller premieredato (serie)',
      fi: 'Julkaisupäivä (elokuva) tai ensi-iltapäivä (sarja)',
      de: 'Erscheinungsdatum (Film) oder Premierendatum (Serie)',
      fr: 'Date de sortie (film) ou de première diffusion (série)',
      es: 'Fecha de estreno (película) o de primera emisión (serie)',
      it: 'Data di uscita (film) o di prima messa in onda (serie)',
      pt: 'Data de lançamento (filme) ou de estreia (série)',
      nl: 'Releasedatum (film) of premièredatum (serie)',
      pl: 'Data premiery (film) lub pierwszej emisji (serial)',
    },
  },
  {
    name: 'genres',
    no: 'sjangre',
    description: {
      en: 'Genres',
      no: 'Sjangre',
      sv: 'Genrer',
      da: 'Genrer',
      fi: 'Lajityypit',
      de: 'Genres',
      fr: 'Genres',
      es: 'Géneros',
      it: 'Generi',
      pt: 'Gêneros',
      nl: 'Genres',
      pl: 'Gatunki',
    },
  },
  {
    name: 'overview',
    no: 'beskrivelse',
    description: {
      en: 'Plot / description',
      no: 'Handling / beskrivelse',
      sv: 'Handling / beskrivning',
      da: 'Handling / beskrivelse',
      fi: 'Juoni / kuvaus',
      de: 'Handlung / Beschreibung',
      fr: 'Intrigue / description',
      es: 'Argumento / descripción',
      it: 'Trama / descrizione',
      pt: 'Enredo / descrição',
      nl: 'Verhaal / beschrijving',
      pl: 'Fabuła / opis',
    },
  },
  {
    name: 'seasons',
    no: 'sesonger',
    description: {
      en: 'Requested seasons, e.g. “1, 2”',
      no: 'Ønskede sesonger, f.eks. «1, 2»',
      sv: 'Önskade säsonger, t.ex. ”1, 2”',
      da: 'Ønskede sæsoner, f.eks. »1, 2«',
      fi: 'Toivotut kaudet, esim. ”1, 2”',
      de: 'Gewünschte Staffeln, z. B. „1, 2“',
      fr: 'Saisons souhaitées, par ex. « 1, 2 »',
      es: 'Temporadas solicitadas, p. ej. «1, 2»',
      it: 'Stagioni richieste, ad es. «1, 2»',
      pt: 'Temporadas pedidas, por ex. “1, 2”',
      nl: 'Gewenste seizoenen, bijv. ‘1, 2’',
      pl: 'Sezony z prośby, np. „1, 2”',
    },
  },
  {
    name: 'reason',
    no: 'årsak',
    description: {
      en: 'Why the wish was declined, or why the user regrets it (empty when no reason was given)',
      no: 'Hvorfor ønsket ble avslått, eller hvorfor brukeren angrer (tom når ingen årsak ble skrevet)',
      sv: 'Varför önskemålet avslogs, eller varför användaren ångrar det (tom när ingen orsak angavs)',
      da: 'Hvorfor ønsket blev afvist, eller hvorfor brugeren fortryder det (tom, når der ikke blev skrevet en årsag)',
      fi: 'Miksi toive hylättiin tai miksi käyttäjä haluaa sen poistettavaksi (tyhjä, jos syytä ei annettu)',
      de: 'Warum der Wunsch abgelehnt wurde oder warum der Nutzer ihn löschen lassen möchte (leer, wenn kein Grund angegeben wurde)',
      fr: 'Pourquoi le souhait a été refusé, ou pourquoi l’utilisateur demande sa suppression (vide si aucun motif n’a été donné)',
      es: 'Por qué se rechazó la solicitud o por qué el usuario pide eliminarla (vacío si no se dio motivo)',
      it: 'Perché la richiesta è stata rifiutata o perché l’utente chiede la rimozione (vuoto se non è stato dato un motivo)',
      pt: 'Por que o pedido foi recusado ou por que o usuário pede a remoção (vazio se nenhum motivo foi dado)',
      nl: 'Waarom de wens is afgewezen of waarom de gebruiker hem wil laten verwijderen (leeg als er geen reden is gegeven)',
      pl: 'Dlaczego prośbę odrzucono albo dlaczego użytkownik prosi o usunięcie (puste, jeśli nie podano powodu)',
    },
  },
  {
    name: 'answer',
    no: 'svar',
    description: {
      en: 'The administrator’s answer when deciding on a regretted wish (empty when none was written)',
      no: 'Svaret fra administrator på en angring (tom når ingen svar ble skrevet)',
      sv: 'Administratörens svar på en ånger (tom när inget svar skrevs)',
      da: 'Administratorens svar på en fortrydelse (tom, når der ikke blev skrevet et svar)',
      fi: 'Ylläpitäjän vastaus poistopyyntöön (tyhjä, jos vastausta ei kirjoitettu)',
      de: 'Die Antwort des Administrators bei der Entscheidung über eine Löschanfrage (leer, wenn keine geschrieben wurde)',
      fr: 'La réponse de l’administrateur à une demande de suppression (vide si aucune n’a été écrite)',
      es: 'La respuesta del administrador al decidir sobre una petición de eliminación (vacío si no se escribió ninguna)',
      it: 'La risposta dell’amministratore quando decide su una richiesta di rimozione (vuoto se non è stata scritta)',
      pt: 'A resposta do administrador ao decidir sobre uma solicitação de remoção (vazio se nenhuma foi escrita)',
      nl: 'Het antwoord van de beheerder bij een beslissing over een verwijderverzoek (leeg als er geen is geschreven)',
      pl: 'Odpowiedź administratora przy decyzji o prośbie o usunięcie (puste, jeśli jej nie napisano)',
    },
  },
  {
    name: 'quality',
    no: 'kvalitet',
    description: {
      en: 'Standard or 4K',
      no: 'Standard eller 4K',
      sv: 'Standard eller 4K',
      da: 'Standard eller 4K',
      fi: 'Vakio tai 4K',
      de: 'Standard oder 4K',
      fr: 'Standard ou 4K',
      es: 'Estándar o 4K',
      it: 'Standard o 4K',
      pt: 'Padrão ou 4K',
      nl: 'Standaard of 4K',
      pl: 'Standardowa lub 4K',
    },
  },
  {
    name: 'status',
    no: 'status',
    description: {
      en: 'Status of the wish',
      no: 'Status på ønsket',
      sv: 'Önskemålets status',
      da: 'Ønskets status',
      fi: 'Toiveen tila',
      de: 'Status des Wunsches',
      fr: 'Statut du souhait',
      es: 'Estado de la solicitud',
      it: 'Stato della richiesta',
      pt: 'Status do pedido',
      nl: 'Status van de wens',
      pl: 'Status prośby',
    },
  },
  {
    name: 'requested_date',
    no: 'ønsket_dato',
    description: {
      en: 'When the wish was sent',
      no: 'Når ønsket ble sendt',
      sv: 'När önskemålet skickades',
      da: 'Hvornår ønsket blev sendt',
      fi: 'Milloin toive lähetettiin',
      de: 'Wann der Wunsch gesendet wurde',
      fr: 'Quand le souhait a été envoyé',
      es: 'Cuándo se envió la solicitud',
      it: 'Quando è stata inviata la richiesta',
      pt: 'Quando o pedido foi enviado',
      nl: 'Wanneer de wens is verstuurd',
      pl: 'Kiedy wysłano prośbę',
    },
  },
  {
    name: 'approved_date',
    no: 'godkjent_dato',
    description: {
      en: 'When the wish was approved',
      no: 'Når ønsket ble godkjent',
      sv: 'När önskemålet godkändes',
      da: 'Hvornår ønsket blev godkendt',
      fi: 'Milloin toive hyväksyttiin',
      de: 'Wann der Wunsch genehmigt wurde',
      fr: 'Quand le souhait a été approuvé',
      es: 'Cuándo se aprobó la solicitud',
      it: 'Quando è stata approvata la richiesta',
      pt: 'Quando o pedido foi aprovado',
      nl: 'Wanneer de wens is goedgekeurd',
      pl: 'Kiedy zatwierdzono prośbę',
    },
  },
  {
    name: 'available_date',
    no: 'tilgjengelig_dato',
    description: {
      en: 'When the title became available',
      no: 'Når tittelen ble tilgjengelig',
      sv: 'När titeln blev tillgänglig',
      da: 'Hvornår titlen blev tilgængelig',
      fi: 'Milloin nimike tuli saataville',
      de: 'Wann der Titel verfügbar wurde',
      fr: 'Quand le titre est devenu disponible',
      es: 'Cuándo el título quedó disponible',
      it: 'Quando il titolo è diventato disponibile',
      pt: 'Quando o título ficou disponível',
      nl: 'Wanneer de titel beschikbaar kwam',
      pl: 'Kiedy tytuł stał się dostępny',
    },
  },
  {
    name: 'available_episodes',
    no: 'tilgjengelige_episoder',
    description: {
      en: 'Episodes on the server, e.g. “S01E01–S01E03 (3 episodes)”',
      no: 'Episoder som er på serveren, f.eks. «S01E01–S01E03 (3 episoder)»',
      sv: 'Avsnitt som finns på servern, t.ex. ”S01E01–S01E03 (3 avsnitt)”',
      da: 'Afsnit på serveren, f.eks. »S01E01–S01E03 (3 afsnit)«',
      fi: 'Palvelimella olevat jaksot, esim. ”S01E01–S01E03 (3 jaksoa)”',
      de: 'Folgen auf dem Server, z. B. „S01E01–S01E03 (3 Folgen)“',
      fr: 'Épisodes sur le serveur, par ex. « S01E01–S01E03 (3 épisodes) »',
      es: 'Episodios en el servidor, p. ej. «S01E01–S01E03 (3 episodios)»',
      it: 'Episodi sul server, ad es. «S01E01–S01E03 (3 episodi)»',
      pt: 'Episódios no servidor, por ex. “S01E01–S01E03 (3 episódios)”',
      nl: 'Afleveringen op de server, bijv. ‘S01E01–S01E03 (3 afleveringen)’',
      pl: 'Odcinki na serwerze, np. „S01E01–S01E03 (3 odc.)”',
    },
  },
  {
    name: 'next_episode',
    no: 'neste_episode',
    description: {
      en: 'The next episode that has not aired yet, e.g. “S01E04 “Title””. Empty when all are out',
      no: 'Neste episode som ikke er sendt ennå, f.eks. «S01E04 «Tittel»». Tom når alle er ute',
      sv: 'Nästa avsnitt som inte har sänts ännu, t.ex. ”S01E04 ”Titel””. Tom när alla har sänts',
      da: 'Næste afsnit, der ikke er sendt endnu, f.eks. »S01E04 »Titel««. Tom, når alle er ude',
      fi: 'Seuraava jakso, jota ei ole vielä esitetty, esim. ”S01E04 ”Nimi””. Tyhjä, kun kaikki on julkaistu',
      de: 'Die nächste Folge, die noch nicht ausgestrahlt wurde, z. B. „S01E04 „Titel““. Leer, wenn alle erschienen sind',
      fr: 'Le prochain épisode pas encore diffusé, par ex. « S01E04 « Titre » ». Vide quand tout est sorti',
      es: 'El siguiente episodio aún no emitido, p. ej. «S01E04 «Título»». Vacío cuando ya han salido todos',
      it: 'Il prossimo episodio non ancora andato in onda, ad es. «S01E04 «Titolo»». Vuoto quando sono usciti tutti',
      pt: 'O próximo episódio que ainda não foi ao ar, por ex. “S01E04 “Título””. Vazio quando todos já saíram',
      nl: 'De volgende aflevering die nog niet is uitgezonden, bijv. ‘S01E04 ‘Titel’’. Leeg als alles uit is',
      pl: 'Następny odcinek, który jeszcze nie został wyemitowany, np. „S01E04 „Tytuł””. Puste, gdy wszystkie już są',
    },
  },
  {
    name: 'next_episode_title',
    no: 'neste_episode_tittel',
    description: {
      en: 'Title of the next episode',
      no: 'Tittel på neste episode',
      sv: 'Titel på nästa avsnitt',
      da: 'Titel på næste afsnit',
      fi: 'Seuraavan jakson nimi',
      de: 'Titel der nächsten Folge',
      fr: 'Titre du prochain épisode',
      es: 'Título del siguiente episodio',
      it: 'Titolo del prossimo episodio',
      pt: 'Título do próximo episódio',
      nl: 'Titel van de volgende aflevering',
      pl: 'Tytuł następnego odcinka',
    },
  },
  {
    name: 'next_episode_time',
    no: 'tid_for_neste_episode',
    description: {
      en: 'Date and time of the next episode',
      no: 'Dato og klokkeslett for neste episode',
      sv: 'Datum och tid för nästa avsnitt',
      da: 'Dato og klokkeslæt for næste afsnit',
      fi: 'Seuraavan jakson päivä ja kellonaika',
      de: 'Datum und Uhrzeit der nächsten Folge',
      fr: 'Date et heure du prochain épisode',
      es: 'Fecha y hora del siguiente episodio',
      it: 'Data e ora del prossimo episodio',
      pt: 'Data e hora do próximo episódio',
      nl: 'Datum en tijd van de volgende aflevering',
      pl: 'Data i godzina następnego odcinka',
    },
  },
  {
    name: 'quota_left',
    no: 'kvote_igjen',
    description: {
      en: 'How many wishes the user has left in the period',
      no: 'Hvor mange ønsker brukeren har igjen i perioden',
      sv: 'Hur många önskemål användaren har kvar i perioden',
      da: 'Hvor mange ønsker brugeren har tilbage i perioden',
      fi: 'Montako toivetta käyttäjällä on jäljellä jaksolla',
      de: 'Wie viele Wünsche der Nutzer im Zeitraum noch hat',
      fr: 'Combien de souhaits il reste à l’utilisateur sur la période',
      es: 'Cuántas solicitudes le quedan al usuario en el periodo',
      it: 'Quante richieste restano all’utente nel periodo',
      pt: 'Quantos pedidos o usuário ainda tem no período',
      nl: 'Hoeveel wensen de gebruiker nog heeft in de periode',
      pl: 'Ile próśb zostało użytkownikowi w danym okresie',
    },
  },
  {
    name: 'pending_requests',
    no: 'ventende_ønsker',
    description: {
      en: 'Number of wishes waiting for approval',
      no: 'Antall ønsker som venter på godkjenning',
      sv: 'Antal önskemål som väntar på godkännande',
      da: 'Antal ønsker, der venter på godkendelse',
      fi: 'Hyväksyntää odottavien toiveiden määrä',
      de: 'Anzahl der Wünsche, die auf Genehmigung warten',
      fr: 'Nombre de souhaits en attente d’approbation',
      es: 'Número de solicitudes pendientes de aprobación',
      it: 'Numero di richieste in attesa di approvazione',
      pt: 'Número de pedidos aguardando aprovação',
      nl: 'Aantal wensen dat op goedkeuring wacht',
      pl: 'Liczba próśb czekających na zatwierdzenie',
    },
  },
  {
    name: 'server_name',
    no: 'servernavn',
    description: {
      en: 'Name of the media server',
      no: 'Navnet på medieserveren',
      sv: 'Namnet på medieservern',
      da: 'Navnet på medieserveren',
      fi: 'Mediapalvelimen nimi',
      de: 'Name des Medienservers',
      fr: 'Nom du serveur multimédia',
      es: 'Nombre del servidor multimedia',
      it: 'Nome del server multimediale',
      pt: 'Nome do servidor de mídia',
      nl: 'Naam van de mediaserver',
      pl: 'Nazwa serwera multimediów',
    },
  },
  {
    name: 'app_name',
    no: 'appnavn',
    description: {
      en: 'Name of the portal',
      no: 'Navnet på portalen',
      sv: 'Portalens namn',
      da: 'Portalens navn',
      fi: 'Portaalin nimi',
      de: 'Name des Portals',
      fr: 'Nom du portail',
      es: 'Nombre del portal',
      it: 'Nome del portale',
      pt: 'Nome do portal',
      nl: 'Naam van het portaal',
      pl: 'Nazwa portalu',
    },
  },
  {
    name: 'link',
    no: 'lenke',
    description: {
      en: 'Link to the portal',
      no: 'Lenke til portalen',
      sv: 'Länk till portalen',
      da: 'Link til portalen',
      fi: 'Linkki portaaliin',
      de: 'Link zum Portal',
      fr: 'Lien vers le portail',
      es: 'Enlace al portal',
      it: 'Link al portale',
      pt: 'Link para o portal',
      nl: 'Link naar het portaal',
      pl: 'Link do portalu',
    },
  },
  {
    name: 'tmdb_link',
    no: 'tmdb_lenke',
    description: {
      en: 'Link to the title on TMDB',
      no: 'Lenke til tittelen på TMDB',
      sv: 'Länk till titeln på TMDB',
      da: 'Link til titlen på TMDB',
      fi: 'Linkki nimikkeeseen TMDB:ssä',
      de: 'Link zum Titel auf TMDB',
      fr: 'Lien vers le titre sur TMDB',
      es: 'Enlace al título en TMDB',
      it: 'Link al titolo su TMDB',
      pt: 'Link para o título no TMDB',
      nl: 'Link naar de titel op TMDB',
      pl: 'Link do tytułu w TMDB',
    },
  },
  {
    name: 'media_link',
    no: 'medielenke',
    description: {
      en: 'Link to the title on the media server (Plex, Jellyfin or Emby), when it is there',
      no: 'Lenke til tittelen på medieserveren (Plex, Jellyfin eller Emby), når den er der',
      sv: 'Länk till titeln på medieservern (Plex, Jellyfin eller Emby), när den finns där',
      da: 'Link til titlen på medieserveren (Plex, Jellyfin eller Emby), når den er der',
      fi: 'Linkki nimikkeeseen mediapalvelimella (Plex, Jellyfin tai Emby), kun se on siellä',
      de: 'Link zum Titel auf dem Medienserver (Plex, Jellyfin oder Emby), sobald er dort ist',
      fr: 'Lien vers le titre sur le serveur multimédia (Plex, Jellyfin ou Emby), quand il y est',
      es: 'Enlace al título en el servidor multimedia (Plex, Jellyfin o Emby), cuando ya está',
      it: 'Link al titolo sul media server (Plex, Jellyfin o Emby), quando è presente',
      pt: 'Link para o título no servidor de mídia (Plex, Jellyfin ou Emby), quando ele já está lá',
      nl: 'Link naar de titel op de mediaserver (Plex, Jellyfin of Emby), zodra hij daar staat',
      pl: 'Link do tytułu na serwerze multimediów (Plex, Jellyfin lub Emby), gdy już tam jest',
    },
  },
  {
    name: 'poster_url',
    no: 'plakat_url',
    description: {
      en: 'Address of the poster image',
      no: 'Adresse til plakatbildet',
      sv: 'Adress till affischbilden',
      da: 'Adresse til plakatbilledet',
      fi: 'Julistekuvan osoite',
      de: 'Adresse des Posterbildes',
      fr: 'Adresse de l’image de l’affiche',
      es: 'Dirección de la imagen del póster',
      it: 'Indirizzo dell’immagine del poster',
      pt: 'Endereço da imagem do pôster',
      nl: 'Adres van de posterafbeelding',
      pl: 'Adres obrazu plakatu',
    },
  },
];

/** The macro name shown in the editor: Norwegian for Norwegian, English otherwise. */
export function macroName(macro: MacroInfo, lang: LanguageCode): string {
  return lang === 'no' ? macro.no : macro.name;
}

/** What the macro holds, in the language. */
export function macroDescription(macro: MacroInfo, lang: LanguageCode): string {
  return macro.description[textLanguage(lang)];
}

/** Keywords for conditional blocks as shown in the editor. */
export function conditionalKeywords(lang: LanguageCode): { ifKey: string; ifNotKey: string } {
  return lang === 'no' ? { ifKey: 'hvis', ifNotKey: 'hvisikke' } : { ifKey: 'if', ifNotKey: 'ifnot' };
}

export const EMAIL_EVENT_IDS: EmailEvent[] = [
  'request_created',
  'request_approved',
  'request_declined_4k',
  'request_declined',
  'request_available',
  'regret_created',
  'regret_approved',
  'regret_declined',
];

/** The events from before regrets; only these have Norwegian templates from before <cover>. */
type BaseEvent = 'request_created' | 'request_approved' | 'request_declined' | 'request_available';
type RegretEvent = 'regret_created' | 'regret_approved' | 'regret_declined';

const EVENT_TEXTS: Record<EmailEvent, { label: Texts; recipient: Texts }> = {
  request_created: {
    label: {
      en: 'New wish',
      no: 'Nytt ønske',
      sv: 'Nytt önskemål',
      da: 'Nyt ønske',
      fi: 'Uusi toive',
      de: 'Neuer Wunsch',
      fr: 'Nouveau souhait',
      es: 'Nueva solicitud',
      it: 'Nuova richiesta',
      pt: 'Novo pedido',
      nl: 'Nieuwe wens',
      pl: 'Nowa prośba',
    },
    recipient: {
      en: 'Sent to the administrator',
      no: 'Sendes til administrator',
      sv: 'Skickas till administratören',
      da: 'Sendes til administratoren',
      fi: 'Lähetetään ylläpitäjälle',
      de: 'Geht an den Administrator',
      fr: 'Envoyé à l’administrateur',
      es: 'Se envía al administrador',
      it: 'Inviata all’amministratore',
      pt: 'Enviado ao administrador',
      nl: 'Gaat naar de beheerder',
      pl: 'Wysyłany do administratora',
    },
  },
  request_approved: {
    label: {
      en: 'Wish approved',
      no: 'Ønske godkjent',
      sv: 'Önskemål godkänt',
      da: 'Ønske godkendt',
      fi: 'Toive hyväksytty',
      de: 'Wunsch genehmigt',
      fr: 'Souhait approuvé',
      es: 'Solicitud aprobada',
      it: 'Richiesta approvata',
      pt: 'Pedido aprovado',
      nl: 'Wens goedgekeurd',
      pl: 'Prośba zatwierdzona',
    },
    recipient: {
      en: 'Sent to the person who made the wish',
      no: 'Sendes til den som ønsket',
      sv: 'Skickas till den som önskade',
      da: 'Sendes til den, der ønskede',
      fi: 'Lähetetään toiveen tekijälle',
      de: 'Geht an die Person, die sich das gewünscht hat',
      fr: 'Envoyé à la personne qui a fait le souhait',
      es: 'Se envía a quien hizo la solicitud',
      it: 'Inviata a chi ha fatto la richiesta',
      pt: 'Enviado a quem fez o pedido',
      nl: 'Gaat naar wie de wens deed',
      pl: 'Wysyłany do osoby proszącej',
    },
  },
  request_declined_4k: {
    label: {
      en: 'Standard instead of 4K',
      no: 'Standard i stedet for 4K',
      sv: 'Standard i stället för 4K',
      da: 'Standard i stedet for 4K',
      fi: 'Vakio 4K:n sijaan',
      de: 'Standard statt 4K',
      fr: 'Standard au lieu de 4K',
      es: 'Estándar en lugar de 4K',
      it: 'Standard invece di 4K',
      pt: 'Padrão em vez de 4K',
      nl: 'Standaard in plaats van 4K',
      pl: 'Standardowa zamiast 4K',
    },
    recipient: {
      en: 'Sent to the person who made the wish',
      no: 'Sendes til den som ønsket',
      sv: 'Skickas till den som önskade',
      da: 'Sendes til den, der ønskede',
      fi: 'Lähetetään toiveen tekijälle',
      de: 'Geht an die Person, die sich das gewünscht hat',
      fr: 'Envoyé à la personne qui a fait le souhait',
      es: 'Se envía a quien hizo la solicitud',
      it: 'Inviata a chi ha fatto la richiesta',
      pt: 'Enviado a quem fez o pedido',
      nl: 'Gaat naar wie de wens deed',
      pl: 'Wysyłany do osoby proszącej',
    },
  },
  request_declined: {
    label: {
      en: 'Wish declined',
      no: 'Ønske avslått',
      sv: 'Önskemål avslaget',
      da: 'Ønske afvist',
      fi: 'Toive hylätty',
      de: 'Wunsch abgelehnt',
      fr: 'Souhait refusé',
      es: 'Solicitud rechazada',
      it: 'Richiesta rifiutata',
      pt: 'Pedido recusado',
      nl: 'Wens afgewezen',
      pl: 'Prośba odrzucona',
    },
    recipient: {
      en: 'Sent to the person who made the wish',
      no: 'Sendes til den som ønsket',
      sv: 'Skickas till den som önskade',
      da: 'Sendes til den, der ønskede',
      fi: 'Lähetetään toiveen tekijälle',
      de: 'Geht an die Person, die sich das gewünscht hat',
      fr: 'Envoyé à la personne qui a fait le souhait',
      es: 'Se envía a quien hizo la solicitud',
      it: 'Inviata a chi ha fatto la richiesta',
      pt: 'Enviado a quem fez o pedido',
      nl: 'Gaat naar wie de wens deed',
      pl: 'Wysyłany do osoby proszącej',
    },
  },
  request_available: {
    label: {
      en: 'Wish available',
      no: 'Ønske tilgjengelig',
      sv: 'Önskemål tillgängligt',
      da: 'Ønske tilgængeligt',
      fi: 'Toive saatavilla',
      de: 'Wunsch verfügbar',
      fr: 'Souhait disponible',
      es: 'Solicitud disponible',
      it: 'Richiesta disponibile',
      pt: 'Pedido disponível',
      nl: 'Wens beschikbaar',
      pl: 'Prośba dostępna',
    },
    recipient: {
      en: 'Sent to the person who made the wish',
      no: 'Sendes til den som ønsket',
      sv: 'Skickas till den som önskade',
      da: 'Sendes til den, der ønskede',
      fi: 'Lähetetään toiveen tekijälle',
      de: 'Geht an die Person, die sich das gewünscht hat',
      fr: 'Envoyé à la personne qui a fait le souhait',
      es: 'Se envía a quien hizo la solicitud',
      it: 'Inviata a chi ha fatto la richiesta',
      pt: 'Enviado a quem fez o pedido',
      nl: 'Gaat naar wie de wens deed',
      pl: 'Wysyłany do osoby proszącej',
    },
  },
  regret_created: {
    label: {
      en: 'Regret sent',
      no: 'Angring sendt',
      sv: 'Ånger skickad',
      da: 'Fortrydelse sendt',
      fi: 'Poistopyyntö lähetetty',
      de: 'Löschanfrage gesendet',
      fr: 'Demande de suppression envoyée',
      es: 'Petición de eliminación enviada',
      it: 'Richiesta di rimozione inviata',
      pt: 'Solicitação de remoção enviada',
      nl: 'Verwijderverzoek verstuurd',
      pl: 'Wysłano prośbę o usunięcie',
    },
    recipient: {
      en: 'Sent to the administrator',
      no: 'Sendes til administrator',
      sv: 'Skickas till administratören',
      da: 'Sendes til administratoren',
      fi: 'Lähetetään ylläpitäjälle',
      de: 'Geht an den Administrator',
      fr: 'Envoyé à l’administrateur',
      es: 'Se envía al administrador',
      it: 'Inviata all’amministratore',
      pt: 'Enviado ao administrador',
      nl: 'Gaat naar de beheerder',
      pl: 'Wysyłany do administratora',
    },
  },
  regret_approved: {
    label: {
      en: 'Regret approved',
      no: 'Angring godkjent',
      sv: 'Ånger godkänd',
      da: 'Fortrydelse godkendt',
      fi: 'Poistopyyntö hyväksytty',
      de: 'Löschanfrage genehmigt',
      fr: 'Demande de suppression approuvée',
      es: 'Petición de eliminación aprobada',
      it: 'Richiesta di rimozione approvata',
      pt: 'Solicitação de remoção aprovada',
      nl: 'Verwijderverzoek goedgekeurd',
      pl: 'Prośba o usunięcie zatwierdzona',
    },
    recipient: {
      en: 'Sent to the person who made the wish',
      no: 'Sendes til den som ønsket',
      sv: 'Skickas till den som önskade',
      da: 'Sendes til den, der ønskede',
      fi: 'Lähetetään toiveen tekijälle',
      de: 'Geht an die Person, die sich das gewünscht hat',
      fr: 'Envoyé à la personne qui a fait le souhait',
      es: 'Se envía a quien hizo la solicitud',
      it: 'Inviata a chi ha fatto la richiesta',
      pt: 'Enviado a quem fez o pedido',
      nl: 'Gaat naar wie de wens deed',
      pl: 'Wysyłany do osoby proszącej',
    },
  },
  regret_declined: {
    label: {
      en: 'Regret declined',
      no: 'Angring avslått',
      sv: 'Ånger avslagen',
      da: 'Fortrydelse afvist',
      fi: 'Poistopyyntö hylätty',
      de: 'Löschanfrage abgelehnt',
      fr: 'Demande de suppression refusée',
      es: 'Petición de eliminación rechazada',
      it: 'Richiesta di rimozione rifiutata',
      pt: 'Solicitação de remoção recusada',
      nl: 'Verwijderverzoek afgewezen',
      pl: 'Prośba o usunięcie odrzucona',
    },
    recipient: {
      en: 'Sent to the person who made the wish',
      no: 'Sendes til den som ønsket',
      sv: 'Skickas till den som önskade',
      da: 'Sendes til den, der ønskede',
      fi: 'Lähetetään toiveen tekijälle',
      de: 'Geht an die Person, die sich das gewünscht hat',
      fr: 'Envoyé à la personne qui a fait le souhait',
      es: 'Se envía a quien hizo la solicitud',
      it: 'Inviata a chi ha fatto la richiesta',
      pt: 'Enviado a quem fez o pedido',
      nl: 'Gaat naar wie de wens deed',
      pl: 'Wysyłany do osoby proszącej',
    },
  },
};

export function emailEventLabel(event: EmailEvent, lang: LanguageCode): string {
  return EVENT_TEXTS[event].label[textLanguage(lang)];
}

export function emailEventRecipient(event: EmailEvent, lang: LanguageCode): string {
  return EVENT_TEXTS[event].recipient[textLanguage(lang)];
}

// --- Words used in macro values ------------------------------------------------

export interface EmailWords {
  movie: string;
  series: string;
  standard: string;
  unlimited: string;
  /** Remaining quota, with {left}, {limit} and {period}. */
  quota: string;
  periods: Record<QuotaPeriod, string>;
  episode: string;
  episodes: string;
  status: Record<MediaRequest['status'], string>;
  /** Quote marks around titles. */
  quote: [string, string];
}

export const EMAIL_WORDS: Record<TextLanguage, EmailWords> = {
  en: {
    movie: 'movie',
    series: 'series',
    standard: 'Standard',
    unlimited: 'unlimited',
    quota: '{left} of {limit} {period}',
    periods: { day: 'per day', week: 'per week', month: 'per month', year: 'per year' },
    episode: 'episode',
    episodes: 'episodes',
    status: {
      pending: 'Awaiting approval',
      approved: 'Approved',
      downloading: 'Downloading',
      available: 'Available',
      declined: 'Declined',
      failed: 'Failed',
      removed: 'Removed',
    },
    quote: ['“', '”'],
  },
  no: {
    movie: 'film',
    series: 'serie',
    standard: 'Standard',
    unlimited: 'ubegrenset',
    quota: '{left} av {limit} {period}',
    periods: { day: 'per dag', week: 'per uke', month: 'per måned', year: 'per år' },
    episode: 'episode',
    episodes: 'episoder',
    status: {
      pending: 'Venter på godkjenning',
      approved: 'Godkjent',
      downloading: 'Lastes ned',
      available: 'Tilgjengelig',
      declined: 'Avslått',
      failed: 'Feilet',
      removed: 'Slettet',
    },
    quote: ['«', '»'],
  },
  sv: {
    movie: 'film',
    series: 'serie',
    standard: 'Standard',
    unlimited: 'obegränsat',
    quota: '{left} av {limit} {period}',
    periods: { day: 'per dag', week: 'per vecka', month: 'per månad', year: 'per år' },
    episode: 'avsnitt',
    episodes: 'avsnitt',
    status: {
      pending: 'Väntar på godkännande',
      approved: 'Godkänt',
      downloading: 'Laddas ner',
      available: 'Tillgängligt',
      declined: 'Avslaget',
      failed: 'Misslyckades',
      removed: 'Borttaget',
    },
    quote: ['”', '”'],
  },
  da: {
    movie: 'film',
    series: 'serie',
    standard: 'Standard',
    unlimited: 'ubegrænset',
    quota: '{left} af {limit} {period}',
    periods: { day: 'pr. dag', week: 'pr. uge', month: 'pr. måned', year: 'pr. år' },
    episode: 'afsnit',
    episodes: 'afsnit',
    status: {
      pending: 'Afventer godkendelse',
      approved: 'Godkendt',
      downloading: 'Downloades',
      available: 'Tilgængelig',
      declined: 'Afvist',
      failed: 'Mislykkedes',
      removed: 'Slettet',
    },
    quote: ['»', '«'],
  },
  fi: {
    movie: 'elokuva',
    series: 'sarja',
    standard: 'Vakio',
    unlimited: 'rajoittamaton',
    quota: '{left}/{limit} {period}',
    periods: { day: 'päivässä', week: 'viikossa', month: 'kuukaudessa', year: 'vuodessa' },
    episode: 'jakso',
    episodes: 'jaksoa',
    status: {
      pending: 'Odottaa hyväksyntää',
      approved: 'Hyväksytty',
      downloading: 'Ladataan',
      available: 'Saatavilla',
      declined: 'Hylätty',
      failed: 'Epäonnistui',
      removed: 'Poistettu',
    },
    quote: ['”', '”'],
  },
  de: {
    movie: 'Film',
    series: 'Serie',
    standard: 'Standard',
    unlimited: 'unbegrenzt',
    quota: '{left} von {limit} {period}',
    periods: {
      day: 'pro Tag',
      week: 'pro Woche',
      month: 'pro Monat',
      year: 'pro Jahr',
    },
    episode: 'Folge',
    episodes: 'Folgen',
    status: {
      pending: 'Wartet auf Genehmigung',
      approved: 'Genehmigt',
      downloading: 'Wird heruntergeladen',
      available: 'Verfügbar',
      declined: 'Abgelehnt',
      failed: 'Fehlgeschlagen',
      removed: 'Gelöscht',
    },
    quote: ['„', '“'],
  },
  fr: {
    movie: 'film',
    series: 'série',
    standard: 'Standard',
    unlimited: 'illimité',
    quota: '{left} sur {limit} {period}',
    periods: {
      day: 'par jour',
      week: 'par semaine',
      month: 'par mois',
      year: 'par an',
    },
    episode: 'épisode',
    episodes: 'épisodes',
    status: {
      pending: 'En attente d’approbation',
      approved: 'Approuvé',
      downloading: 'En téléchargement',
      available: 'Disponible',
      declined: 'Refusé',
      failed: 'Échec',
      removed: 'Supprimé',
    },
    quote: ['« ', ' »'],
  },
  es: {
    movie: 'película',
    series: 'serie',
    standard: 'Estándar',
    unlimited: 'ilimitado',
    quota: '{left} de {limit} {period}',
    periods: {
      day: 'al día',
      week: 'a la semana',
      month: 'al mes',
      year: 'al año',
    },
    episode: 'episodio',
    episodes: 'episodios',
    status: {
      pending: 'Pendiente de aprobación',
      approved: 'Aprobada',
      downloading: 'Descargando',
      available: 'Disponible',
      declined: 'Rechazada',
      failed: 'Fallida',
      removed: 'Eliminada',
    },
    quote: ['«', '»'],
  },
  it: {
    movie: 'film',
    series: 'serie',
    standard: 'Standard',
    unlimited: 'illimitata',
    quota: '{left} su {limit} {period}',
    periods: {
      day: 'al giorno',
      week: 'a settimana',
      month: 'al mese',
      year: 'all’anno',
    },
    episode: 'episodio',
    episodes: 'episodi',
    status: {
      pending: 'In attesa di approvazione',
      approved: 'Approvata',
      downloading: 'In download',
      available: 'Disponibile',
      declined: 'Rifiutata',
      failed: 'Non riuscita',
      removed: 'Eliminata',
    },
    quote: ['«', '»'],
  },
  pt: {
    movie: 'filme',
    series: 'série',
    standard: 'Padrão',
    unlimited: 'ilimitado',
    quota: '{left} de {limit} {period}',
    periods: {
      day: 'por dia',
      week: 'por semana',
      month: 'por mês',
      year: 'por ano',
    },
    episode: 'episódio',
    episodes: 'episódios',
    status: {
      pending: 'Aguardando aprovação',
      approved: 'Aprovado',
      downloading: 'Baixando',
      available: 'Disponível',
      declined: 'Recusado',
      failed: 'Falhou',
      removed: 'Removido',
    },
    quote: ['“', '”'],
  },
  nl: {
    movie: 'film',
    series: 'serie',
    standard: 'Standaard',
    unlimited: 'onbeperkt',
    quota: '{left} van {limit} {period}',
    periods: {
      day: 'per dag',
      week: 'per week',
      month: 'per maand',
      year: 'per jaar',
    },
    episode: 'aflevering',
    episodes: 'afleveringen',
    status: {
      pending: 'Wacht op goedkeuring',
      approved: 'Goedgekeurd',
      downloading: 'Wordt gedownload',
      available: 'Beschikbaar',
      declined: 'Afgewezen',
      failed: 'Mislukt',
      removed: 'Verwijderd',
    },
    quote: ['‘', '’'],
  },
  pl: {
    movie: 'film',
    series: 'serial',
    standard: 'Standardowa',
    unlimited: 'bez limitu',
    quota: '{left} z {limit} {period}',
    periods: {
      day: 'na dzień',
      week: 'na tydzień',
      month: 'na miesiąc',
      year: 'na rok',
    },
    episode: 'odc.',
    episodes: 'odc.',
    status: {
      pending: 'Czeka na zatwierdzenie',
      approved: 'Zatwierdzona',
      downloading: 'Pobieranie',
      available: 'Dostępna',
      declined: 'Odrzucona',
      failed: 'Niepowodzenie',
      removed: 'Usunięta',
    },
    quote: ['„', '”'],
  },
};

/** The words for a language (English (US) uses the English ones). */
export function emailWords(lang: LanguageCode): EmailWords {
  return EMAIL_WORDS[textLanguage(lang)];
}

export function quotaPhrase(lang: LanguageCode, left: number, limit: number, period: QuotaPeriod): string {
  const w = emailWords(lang);
  return w.quota.replace('{left}', String(left)).replace('{limit}', String(limit)).replace('{period}', w.periods[period]);
}

export function quoted(lang: LanguageCode, text: string): string {
  const [open, close] = emailWords(lang).quote;
  return `${open}${text}${close}`;
}

export function episodeCount(lang: LanguageCode, n: number): string {
  const w = emailWords(lang);
  return `${n} ${n === 1 ? w.episode : w.episodes}`;
}

export function formatEmailDateTime(lang: LanguageCode, iso: string | null | undefined, hour12 = false): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat(LOCALES[lang], { dateStyle: 'long', timeStyle: 'short', hour12 }).format(new Date(iso));
}

export function formatEmailDate(lang: LanguageCode, iso: string | null | undefined): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat(LOCALES[lang], { dateStyle: 'long' }).format(new Date(iso));
}

// --- Default templates ---------------------------------------------------------------

const lines = (...l: string[]) => l.join('\n');

/** Templates for regretted wishes (added after <cover>, so they have no older versions). */
const REGRET_TEMPLATES: Record<TextLanguage, Record<RegretEvent, Omit<EmailTemplate, 'enabled'>>> = {
  no: {
    regret_created: {
      subject: 'Angring: <brukernavn> vil fjerne <tittel>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hei!',
        '',
        '<brukernavn> angrer på ønsket om <type> «<tittel>» (<år>) og ber om at det slettes fra <servernavn>.',
        '<hvis:sesonger>Sesonger: <sesonger>',
        '</hvis><hvis:årsak>Årsak: <årsak>',
        '</hvis>',
        'Velg om det skal slettes eller beholdes her: <lenke>',
        '',
        'Hilsen <appnavn>',
      ),
    },
    regret_approved: {
      subject: 'Angringen din er godkjent: <tittel>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hei <brukernavn>!',
        '',
        'Administrator har godkjent angringen din for <type> «<tittel>» (<år>). Den fjernes fra <servernavn>, med mindre andre også har ønsket den.',
        '<hvis:svar>Svar fra administrator: <svar>',
        '</hvis>',
        'Hilsen <appnavn>',
      ),
    },
    regret_declined: {
      subject: '<tittel> blir værende på <servernavn>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hei <brukernavn>!',
        '',
        'Du ba om å få fjernet <type> «<tittel>» (<år>), men administrator har valgt å beholde den på <servernavn>.',
        '<hvis:svar>Svar fra administrator: <svar>',
        '</hvis>',
        'Hilsen <appnavn>',
      ),
    },
  },
  en: {
    regret_created: {
      subject: 'Regret: <username> wants <title> removed',
      body: lines(
        '<logo>',
        '<cover>',
        'Hi!',
        '',
        '<username> regrets the wish for the <type> “<title>” (<year>) and asks for it to be deleted from <server_name>.',
        '<if:seasons>Seasons: <seasons>',
        '</if><if:reason>Reason: <reason>',
        '</if>',
        'Choose to delete or keep it here: <link>',
        '',
        'Regards, <app_name>',
      ),
    },
    regret_approved: {
      subject: 'Your regret was approved: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hi <username>!',
        '',
        'The administrator approved your regret for the <type> “<title>” (<year>). It is removed from <server_name>, unless others wished for it too.',
        '<if:answer>Answer from the administrator: <answer>',
        '</if>',
        'Regards, <app_name>',
      ),
    },
    regret_declined: {
      subject: '<title> stays on <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hi <username>!',
        '',
        'You asked for the <type> “<title>” (<year>) to be removed, but the administrator has decided to keep it on <server_name>.',
        '<if:answer>Answer from the administrator: <answer>',
        '</if>',
        'Regards, <app_name>',
      ),
    },
  },
  sv: {
    regret_created: {
      subject: 'Ånger: <username> vill ta bort <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hej!',
        '',
        '<username> ångrar önskemålet om <type> ”<title>” (<year>) och ber att det tas bort från <server_name>.',
        '<if:seasons>Säsonger: <seasons>',
        '</if><if:reason>Orsak: <reason>',
        '</if>',
        'Välj att ta bort eller behålla det här: <link>',
        '',
        'Hälsningar <app_name>',
      ),
    },
    regret_approved: {
      subject: 'Din ånger är godkänd: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hej <username>!',
        '',
        'Administratören har godkänt din ånger för <type> ”<title>” (<year>). Den tas bort från <server_name>, om inte andra också har önskat den.',
        '<if:answer>Svar från administratören: <answer>',
        '</if>',
        'Hälsningar <app_name>',
      ),
    },
    regret_declined: {
      subject: '<title> blir kvar på <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hej <username>!',
        '',
        'Du bad om att få <type> ”<title>” (<year>) borttagen, men administratören har valt att behålla den på <server_name>.',
        '<if:answer>Svar från administratören: <answer>',
        '</if>',
        'Hälsningar <app_name>',
      ),
    },
  },
  da: {
    regret_created: {
      subject: 'Fortrydelse: <username> vil have <title> fjernet',
      body: lines(
        '<logo>',
        '<cover>',
        'Hej!',
        '',
        '<username> fortryder ønsket om <type> »<title>« (<year>) og beder om, at det slettes fra <server_name>.',
        '<if:seasons>Sæsoner: <seasons>',
        '</if><if:reason>Årsag: <reason>',
        '</if>',
        'Vælg at slette eller beholde det her: <link>',
        '',
        'Hilsen <app_name>',
      ),
    },
    regret_approved: {
      subject: 'Din fortrydelse er godkendt: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hej <username>!',
        '',
        'Administratoren har godkendt din fortrydelse for <type> »<title>« (<year>). Den fjernes fra <server_name>, medmindre andre også har ønsket den.',
        '<if:answer>Svar fra administratoren: <answer>',
        '</if>',
        'Hilsen <app_name>',
      ),
    },
    regret_declined: {
      subject: '<title> bliver på <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hej <username>!',
        '',
        'Du bad om at få <type> »<title>« (<year>) fjernet, men administratoren har valgt at beholde den på <server_name>.',
        '<if:answer>Svar fra administratoren: <answer>',
        '</if>',
        'Hilsen <app_name>',
      ),
    },
  },
  fi: {
    regret_created: {
      subject: 'Poistopyyntö: <username> haluaa poistaa nimikkeen <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hei!',
        '',
        '<username> haluaa perua toiveensa (<type> ”<title>”, <year>) ja pyytää sen poistamista palvelimelta <server_name>.',
        '<if:seasons>Kaudet: <seasons>',
        '</if><if:reason>Syy: <reason>',
        '</if>',
        'Valitse poistetaanko vai säilytetäänkö se: <link>',
        '',
        'Terveisin <app_name>',
      ),
    },
    regret_approved: {
      subject: 'Poistopyyntösi hyväksyttiin: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hei <username>!',
        '',
        'Ylläpitäjä hyväksyi poistopyyntösi (<type> ”<title>”, <year>). Se poistetaan palvelimelta <server_name>, ellei joku muu ole myös toivonut sitä.',
        '<if:answer>Ylläpitäjän vastaus: <answer>',
        '</if>',
        'Terveisin <app_name>',
      ),
    },
    regret_declined: {
      subject: '<title> jää palvelimelle <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hei <username>!',
        '',
        'Pyysit poistamaan nimikkeen (<type> ”<title>”, <year>), mutta ylläpitäjä päätti säilyttää sen palvelimella <server_name>.',
        '<if:answer>Ylläpitäjän vastaus: <answer>',
        '</if>',
        'Terveisin <app_name>',
      ),
    },
  },
  de: {
    regret_created: {
      subject: 'Löschanfrage: <username> möchte <title> entfernen lassen',
      body: lines(
        '<logo>',
        '<cover>',
        'Hallo!',
        '',
        '<username> möchte den Wunsch „<title>“ (<type>, <year>) nicht mehr und bittet, ihn von <server_name> zu löschen.',
        '<if:seasons>Staffeln: <seasons>',
        '</if><if:reason>Grund: <reason>',
        '</if>',
        'Löschen oder behalten kannst du hier: <link>',
        '',
        'Viele Grüße, <app_name>',
      ),
    },
    regret_approved: {
      subject: 'Deine Löschanfrage wurde genehmigt: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hallo <username>!',
        '',
        'Der Administrator hat deine Löschanfrage für „<title>“ (<type>, <year>) genehmigt. Der Titel wird von <server_name> entfernt, sofern ihn nicht auch andere gewünscht haben.',
        '<if:answer>Antwort des Administrators: <answer>',
        '</if>',
        'Viele Grüße, <app_name>',
      ),
    },
    regret_declined: {
      subject: '<title> bleibt auf <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hallo <username>!',
        '',
        'Du hast darum gebeten, „<title>“ (<type>, <year>) zu entfernen, aber der Administrator hat entschieden, den Titel auf <server_name> zu behalten.',
        '<if:answer>Antwort des Administrators: <answer>',
        '</if>',
        'Viele Grüße, <app_name>',
      ),
    },
  },
  fr: {
    regret_created: {
      subject: 'Demande de suppression : <username> veut retirer <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Bonjour,',
        '',
        '<username> ne veut plus de son souhait « <title> » (<type>, <year>) et demande sa suppression de <server_name>.',
        '<if:seasons>Saisons : <seasons>',
        '</if><if:reason>Motif : <reason>',
        '</if>',
        'Choisissez de le supprimer ou de le garder ici : <link>',
        '',
        'Cordialement, <app_name>',
      ),
    },
    regret_approved: {
      subject: 'Votre demande de suppression a été approuvée : <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Bonjour <username>,',
        '',
        'L’administrateur a approuvé votre demande de suppression de « <title> » (<type>, <year>). Le titre est retiré de <server_name>, sauf si d’autres l’ont aussi souhaité.',
        '<if:answer>Réponse de l’administrateur : <answer>',
        '</if>',
        'Cordialement, <app_name>',
      ),
    },
    regret_declined: {
      subject: '<title> reste sur <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Bonjour <username>,',
        '',
        'Vous avez demandé la suppression de « <title> » (<type>, <year>), mais l’administrateur a décidé de le garder sur <server_name>.',
        '<if:answer>Réponse de l’administrateur : <answer>',
        '</if>',
        'Cordialement, <app_name>',
      ),
    },
  },
  es: {
    regret_created: {
      subject: 'Petición de eliminación: <username> quiere quitar <title>',
      body: lines(
        '<logo>',
        '<cover>',
        '¡Hola!',
        '',
        '<username> ya no quiere su solicitud de «<title>» (<type>, <year>) y pide que se elimine de <server_name>.',
        '<if:seasons>Temporadas: <seasons>',
        '</if><if:reason>Motivo: <reason>',
        '</if>',
        'Elige eliminarlo o conservarlo aquí: <link>',
        '',
        'Saludos, <app_name>',
      ),
    },
    regret_approved: {
      subject: 'Tu petición de eliminación fue aprobada: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        '¡Hola, <username>!',
        '',
        'El administrador aprobó tu petición de eliminar «<title>» (<type>, <year>). Se quita de <server_name>, salvo que otros también lo hayan solicitado.',
        '<if:answer>Respuesta del administrador: <answer>',
        '</if>',
        'Saludos, <app_name>',
      ),
    },
    regret_declined: {
      subject: '<title> se queda en <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        '¡Hola, <username>!',
        '',
        'Pediste que se eliminara «<title>» (<type>, <year>), pero el administrador ha decidido conservarlo en <server_name>.',
        '<if:answer>Respuesta del administrador: <answer>',
        '</if>',
        'Saludos, <app_name>',
      ),
    },
  },
  it: {
    regret_created: {
      subject: 'Richiesta di rimozione: <username> vuole rimuovere <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Ciao!',
        '',
        '<username> non vuole più la richiesta «<title>» (<type>, <year>) e chiede di eliminarla da <server_name>.',
        '<if:seasons>Stagioni: <seasons>',
        '</if><if:reason>Motivo: <reason>',
        '</if>',
        'Scegli se eliminarlo o tenerlo qui: <link>',
        '',
        'Saluti, <app_name>',
      ),
    },
    regret_approved: {
      subject: 'La tua richiesta di rimozione è stata approvata: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Ciao <username>!',
        '',
        'L’amministratore ha approvato la tua richiesta di rimozione per «<title>» (<type>, <year>). Viene rimosso da <server_name>, a meno che anche altri lo abbiano richiesto.',
        '<if:answer>Risposta dell’amministratore: <answer>',
        '</if>',
        'Saluti, <app_name>',
      ),
    },
    regret_declined: {
      subject: '<title> resta su <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Ciao <username>!',
        '',
        'Hai chiesto di rimuovere «<title>» (<type>, <year>), ma l’amministratore ha deciso di tenerlo su <server_name>.',
        '<if:answer>Risposta dell’amministratore: <answer>',
        '</if>',
        'Saluti, <app_name>',
      ),
    },
  },
  pt: {
    regret_created: {
      subject: 'Solicitação de remoção: <username> quer tirar <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Olá!',
        '',
        '<username> não quer mais o pedido de “<title>” (<type>, <year>) e pede que seja removido de <server_name>.',
        '<if:seasons>Temporadas: <seasons>',
        '</if><if:reason>Motivo: <reason>',
        '</if>',
        'Escolha remover ou manter aqui: <link>',
        '',
        'Abraços, <app_name>',
      ),
    },
    regret_approved: {
      subject: 'Sua solicitação de remoção foi aprovada: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Olá, <username>!',
        '',
        'O administrador aprovou sua solicitação de remoção de “<title>” (<type>, <year>). O título é removido de <server_name>, a menos que outras pessoas também o tenham pedido.',
        '<if:answer>Resposta do administrador: <answer>',
        '</if>',
        'Abraços, <app_name>',
      ),
    },
    regret_declined: {
      subject: '<title> continua em <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Olá, <username>!',
        '',
        'Você pediu a remoção de “<title>” (<type>, <year>), mas o administrador decidiu manter o título em <server_name>.',
        '<if:answer>Resposta do administrador: <answer>',
        '</if>',
        'Abraços, <app_name>',
      ),
    },
  },
  nl: {
    regret_created: {
      subject: 'Verwijderverzoek: <username> wil <title> laten verwijderen',
      body: lines(
        '<logo>',
        '<cover>',
        'Hallo!',
        '',
        '<username> wil de wens ‘<title>’ (<type>, <year>) niet meer en vraagt om hem van <server_name> te verwijderen.',
        '<if:seasons>Seizoenen: <seasons>',
        '</if><if:reason>Reden: <reason>',
        '</if>',
        'Kies hier of je hem verwijdert of houdt: <link>',
        '',
        'Groeten, <app_name>',
      ),
    },
    regret_approved: {
      subject: 'Je verwijderverzoek is goedgekeurd: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hallo <username>!',
        '',
        'De beheerder heeft je verwijderverzoek voor ‘<title>’ (<type>, <year>) goedgekeurd. De titel wordt van <server_name> verwijderd, tenzij anderen hem ook wensten.',
        '<if:answer>Antwoord van de beheerder: <answer>',
        '</if>',
        'Groeten, <app_name>',
      ),
    },
    regret_declined: {
      subject: '<title> blijft op <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hallo <username>!',
        '',
        'Je vroeg om ‘<title>’ (<type>, <year>) te verwijderen, maar de beheerder heeft besloten hem op <server_name> te houden.',
        '<if:answer>Antwoord van de beheerder: <answer>',
        '</if>',
        'Groeten, <app_name>',
      ),
    },
  },
  pl: {
    regret_created: {
      subject: 'Prośba o usunięcie: <username> chce usunąć <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Cześć!',
        '',
        '<username> już nie chce „<title>” (<type>, <year>) i prosi o usunięcie z <server_name>.',
        '<if:seasons>Sezony: <seasons>',
        '</if><if:reason>Powód: <reason>',
        '</if>',
        'Zdecyduj, czy usunąć, czy zachować: <link>',
        '',
        'Pozdrawiamy, <app_name>',
      ),
    },
    regret_approved: {
      subject: 'Twoja prośba o usunięcie została zatwierdzona: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Cześć <username>!',
        '',
        'Administrator zatwierdził Twoją prośbę o usunięcie „<title>” (<type>, <year>). Tytuł zostanie usunięty z <server_name>, chyba że prosili o niego także inni.',
        '<if:answer>Odpowiedź administratora: <answer>',
        '</if>',
        'Pozdrawiamy, <app_name>',
      ),
    },
    regret_declined: {
      subject: '<title> zostaje na <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Cześć <username>!',
        '',
        'Prosisz o usunięcie „<title>” (<type>, <year>), ale administrator zdecydował, że tytuł zostaje na <server_name>.',
        '<if:answer>Odpowiedź administratora: <answer>',
        '</if>',
        'Pozdrawiamy, <app_name>',
      ),
    },
  },
};

/** Norwegian defaults from before <cover> existed; still recognised as "untouched" so they can be upgraded. */
const LEGACY_NO_TEMPLATES: Record<BaseEvent, Omit<EmailTemplate, 'enabled'>> = {
  request_created: {
    subject: 'Nytt ønske: <tittel> (<type>)',
    body: lines(
      '<logo>',
      'Hei!',
      '',
      '<brukernavn> har ønsket <type> «<tittel>» (<år>) i <kvalitet>.',
      '<hvis:sesonger>Sesonger: <sesonger>',
      '</hvis>',
      '<beskrivelse>',
      '',
      'Det er nå <ventende_ønsker> ønske(r) som venter på godkjenning.',
      'Godkjenn eller avslå her: <lenke>'
    ),
  },
  request_approved: {
    subject: 'Ønsket ditt er godkjent: <tittel>',
    body: lines(
      '<logo>',
      'Hei <brukernavn>!',
      '',
      'Ønsket ditt om <type> «<tittel>» (<år>) er godkjent og lastes ned til <servernavn>.',
      '<hvis:sesonger>Sesonger: <sesonger>',
      '</hvis>',
      'Du får en ny e-post når den er klar til å se.',
      '',
      'Hilsen <appnavn>'
    ),
  },
  request_declined: {
    subject: 'Ønsket ditt ble avslått: <tittel>',
    body: lines(
      '<logo>',
      'Hei <brukernavn>!',
      '',
      'Ønsket ditt om <type> «<tittel>» (<år>) ble dessverre avslått.',
      'Ønsket teller ikke på kvoten din. Du har <kvote_igjen> ønsker igjen.',
      '',
      'Hilsen <appnavn>'
    ),
  },
  request_available: {
    subject: '<tittel> er klar på <servernavn>',
    body: lines(
      '<logo>',
      'Hei <brukernavn>!',
      '',
      '«<tittel>» er nå tilgjengelig på <servernavn>.',
      '<hvis:tilgjengelige_episoder>Tilgjengelig nå: <tilgjengelige_episoder>',
      '</hvis><hvis:neste_episode>Neste episode, <neste_episode>, kommer <tid_for_neste_episode>.',
      '</hvis>',
      'God fornøyelse!',
      '',
      'Hilsen <appnavn>'
    ),
  },
};

/** A 4K wish declined in 4K and approved in standard quality instead (added after <cover>, so no older versions). */
const DECLINED_4K_TEMPLATES: Record<TextLanguage, Record<'request_declined_4k', Omit<EmailTemplate, 'enabled'>>> = {
  no: {
    request_declined_4k: {
      subject: 'Ønsket ditt er godkjent i standard kvalitet: <tittel>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hei <brukernavn>!',
        '',
        'Ønsket ditt om <type> «<tittel>» (<år>) i 4K ble avslått, men det er godkjent i standard kvalitet og lastes ned til <servernavn>.',
        '<hvis:sesonger>Sesonger: <sesonger>',
        '</hvis><hvis:årsak>Hvorfor ikke 4K: <årsak>',
        '</hvis>',
        'Du får en ny e-post når den er klar til å se.',
        '',
        'Hilsen <appnavn>',
      ),
    },
  },
  en: {
    request_declined_4k: {
      subject: 'Your wish is approved in Standard quality: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hi <username>!',
        '',
        'Your wish for the <type> “<title>” (<year>) in 4K was declined, but it has been approved in Standard quality and is being downloaded to <server_name>.',
        '<if:seasons>Seasons: <seasons>',
        '</if><if:reason>Why not 4K: <reason>',
        '</if>',
        'You will get another e-mail when it is ready to watch.',
        '',
        'Regards, <app_name>',
      ),
    },
  },
  sv: {
    request_declined_4k: {
      subject: 'Ditt önskemål är godkänt i standardkvalitet: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hej <username>!',
        '',
        'Ditt önskemål om <type> ”<title>” (<year>) i 4K avslogs, men det är godkänt i standardkvalitet och laddas ner till <server_name>.',
        '<if:seasons>Säsonger: <seasons>',
        '</if><if:reason>Varför inte 4K: <reason>',
        '</if>',
        'Du får ett nytt mejl när det är klart att titta på.',
        '',
        'Hälsningar <app_name>',
      ),
    },
  },
  da: {
    request_declined_4k: {
      subject: 'Dit ønske er godkendt i standardkvalitet: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hej <username>!',
        '',
        'Dit ønske om <type> »<title>« (<year>) i 4K blev afvist, men det er godkendt i standardkvalitet og downloades til <server_name>.',
        '<if:seasons>Sæsoner: <seasons>',
        '</if><if:reason>Hvorfor ikke 4K: <reason>',
        '</if>',
        'Du får en ny e-mail, når den er klar til at se.',
        '',
        'Hilsen <app_name>',
      ),
    },
  },
  fi: {
    request_declined_4k: {
      subject: 'Toiveesi on hyväksytty vakiolaatuisena: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hei <username>!',
        '',
        'Toivettasi ”<title>” (<year>) ei hyväksytty 4K-laatuisena, mutta se on hyväksytty vakiolaatuisena, ja se ladataan palvelimelle <server_name>.',
        '<if:seasons>Kaudet: <seasons>',
        '</if><if:reason>Miksi ei 4K: <reason>',
        '</if>',
        'Saat uuden sähköpostin, kun se on valmis katsottavaksi.',
        '',
        'Terveisin <app_name>',
      ),
    },
  },
  de: {
    request_declined_4k: {
      subject: 'Dein Wunsch wurde in Standardqualität genehmigt: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hallo <username>!',
        '',
        'Dein Wunsch „<title>“ (<type>, <year>) in 4K wurde abgelehnt, aber in Standardqualität genehmigt und wird auf <server_name> heruntergeladen.',
        '<if:seasons>Staffeln: <seasons>',
        '</if><if:reason>Warum nicht 4K: <reason>',
        '</if>',
        'Du bekommst eine weitere E-Mail, sobald alles bereit ist.',
        '',
        'Viele Grüße, <app_name>',
      ),
    },
  },
  fr: {
    request_declined_4k: {
      subject: 'Votre souhait a été approuvé en qualité standard : <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Bonjour <username>,',
        '',
        'Votre souhait « <title> » (<type>, <year>) en 4K a été refusé, mais il a été approuvé en qualité standard et est en cours de téléchargement sur <server_name>.',
        '<if:seasons>Saisons : <seasons>',
        '</if><if:reason>Pourquoi pas en 4K : <reason>',
        '</if>',
        'Vous recevrez un autre e-mail quand il sera prêt à regarder.',
        '',
        'Cordialement, <app_name>',
      ),
    },
  },
  es: {
    request_declined_4k: {
      subject: 'Tu solicitud ha sido aprobada en calidad estándar: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        '¡Hola, <username>!',
        '',
        'Tu solicitud de «<title>» (<type>, <year>) en 4K fue rechazada, pero ha sido aprobada en calidad estándar y se está descargando en <server_name>.',
        '<if:seasons>Temporadas: <seasons>',
        '</if><if:reason>Por qué no en 4K: <reason>',
        '</if>',
        'Recibirás otro correo cuando esté lista para ver.',
        '',
        'Saludos, <app_name>',
      ),
    },
  },
  it: {
    request_declined_4k: {
      subject: 'La tua richiesta è stata approvata in qualità standard: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Ciao <username>!',
        '',
        'La tua richiesta per «<title>» (<type>, <year>) in 4K è stata rifiutata, ma è stata approvata in qualità standard e viene scaricata su <server_name>.',
        '<if:seasons>Stagioni: <seasons>',
        '</if><if:reason>Perché non in 4K: <reason>',
        '</if>',
        'Riceverai un’altra e-mail quando sarà pronto da guardare.',
        '',
        'Saluti, <app_name>',
      ),
    },
  },
  pt: {
    request_declined_4k: {
      subject: 'Seu pedido foi aprovado em qualidade padrão: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Olá, <username>!',
        '',
        'Seu pedido de “<title>” (<type>, <year>) em 4K foi recusado, mas foi aprovado em qualidade padrão e está sendo baixado para <server_name>.',
        '<if:seasons>Temporadas: <seasons>',
        '</if><if:reason>Por que não em 4K: <reason>',
        '</if>',
        'Você vai receber outro e-mail quando estiver pronto para assistir.',
        '',
        'Abraços, <app_name>',
      ),
    },
  },
  nl: {
    request_declined_4k: {
      subject: 'Je wens is goedgekeurd in standaardkwaliteit: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hallo <username>!',
        '',
        'Je wens ‘<title>’ (<type>, <year>) in 4K is afgewezen, maar is goedgekeurd in standaardkwaliteit en wordt gedownload naar <server_name>.',
        '<if:seasons>Seizoenen: <seasons>',
        '</if><if:reason>Waarom geen 4K: <reason>',
        '</if>',
        'Je krijgt nog een e-mail zodra hij klaar is om te kijken.',
        '',
        'Groeten, <app_name>',
      ),
    },
  },
  pl: {
    request_declined_4k: {
      subject: 'Twoja prośba została zatwierdzona w jakości standardowej: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Cześć <username>!',
        '',
        'Twoja prośba o „<title>” (<type>, <year>) w 4K została odrzucona, ale zatwierdzono ją w jakości standardowej i trwa pobieranie na <server_name>.',
        '<if:seasons>Sezony: <seasons>',
        '</if><if:reason>Dlaczego nie 4K: <reason>',
        '</if>',
        'Dostaniesz kolejny e-mail, gdy będzie gotowe do obejrzenia.',
        '',
        'Pozdrawiamy, <app_name>',
      ),
    },
  },
};

/** Puts <cover> on the line after <logo>, or first when there is no logo. Leaves templates that have it alone. */
export function withCover(body: string): string {
  if (/<cover>/i.test(body)) return body;
  const logo = /<logo>[ \t]*\n?/i.exec(body);
  if (logo) {
    const end = logo.index + logo[0].length;
    const sep = logo[0].endsWith('\n') ? '' : '\n';
    return `${body.slice(0, end)}${sep}<cover>\n${body.slice(end)}`;
  }
  return `<cover>\n${body}`;
}

const NO_TEMPLATES: Record<EmailEvent, Omit<EmailTemplate, 'enabled'>> = {
  ...(Object.fromEntries(
    (Object.keys(LEGACY_NO_TEMPLATES) as BaseEvent[]).map((ev) => [
      ev,
      { subject: LEGACY_NO_TEMPLATES[ev].subject, body: withCover(LEGACY_NO_TEMPLATES[ev].body) },
    ])
  ) as Record<BaseEvent, Omit<EmailTemplate, 'enabled'>>),
  ...REGRET_TEMPLATES.no,
  ...DECLINED_4K_TEMPLATES.no,
};

const TEMPLATES: Record<TextLanguage, Record<EmailEvent, Omit<EmailTemplate, 'enabled'>>> = {
  no: NO_TEMPLATES,
  en: {
    ...REGRET_TEMPLATES.en,
    ...DECLINED_4K_TEMPLATES.en,
    request_created: {
      subject: 'New wish: <title> (<type>)',
      body: lines(
        '<logo>',
        '<cover>',
        'Hi!',
        '',
        '<username> has wished for the <type> “<title>” (<year>) in <quality>.',
        '<if:seasons>Seasons: <seasons>',
        '</if>',
        '<overview>',
        '',
        'There are now <pending_requests> wish(es) waiting for approval.',
        'Approve or decline here: <link>'
      ),
    },
    request_approved: {
      subject: 'Your wish has been approved: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hi <username>!',
        '',
        'Your wish for the <type> “<title>” (<year>) has been approved and is being downloaded to <server_name>.',
        '<if:seasons>Seasons: <seasons>',
        '</if>',
        'You will get another e-mail when it is ready to watch.',
        '',
        'Regards, <app_name>'
      ),
    },
    request_declined: {
      subject: 'Your wish was declined: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hi <username>!',
        '',
        'Unfortunately, your wish for the <type> “<title>” (<year>) was declined.',
        'It does not count towards your quota. You have <quota_left> wishes left.',
        '',
        'Regards, <app_name>'
      ),
    },
    request_available: {
      subject: '<title> is ready on <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hi <username>!',
        '',
        '“<title>” is now available on <server_name>.',
        '<if:available_episodes>Available now: <available_episodes>',
        '</if><if:next_episode>The next episode, <next_episode>, airs <next_episode_time>.',
        '</if>',
        'Enjoy!',
        '',
        'Regards, <app_name>'
      ),
    },
  },
  sv: {
    ...REGRET_TEMPLATES.sv,
    ...DECLINED_4K_TEMPLATES.sv,
    request_created: {
      subject: 'Nytt önskemål: <title> (<type>)',
      body: lines(
        '<logo>',
        '<cover>',
        'Hej!',
        '',
        '<username> har önskat <type> ”<title>” (<year>) i <quality>.',
        '<if:seasons>Säsonger: <seasons>',
        '</if>',
        '<overview>',
        '',
        'Nu väntar <pending_requests> önskemål på godkännande.',
        'Godkänn eller avslå här: <link>'
      ),
    },
    request_approved: {
      subject: 'Ditt önskemål är godkänt: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hej <username>!',
        '',
        'Ditt önskemål om <type> ”<title>” (<year>) är godkänt och laddas ner till <server_name>.',
        '<if:seasons>Säsonger: <seasons>',
        '</if>',
        'Du får ett nytt mejl när det är klart att titta på.',
        '',
        'Hälsningar <app_name>'
      ),
    },
    request_declined: {
      subject: 'Ditt önskemål avslogs: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hej <username>!',
        '',
        'Ditt önskemål om <type> ”<title>” (<year>) avslogs tyvärr.',
        'Det räknas inte mot din kvot. Du har <quota_left> önskemål kvar.',
        '',
        'Hälsningar <app_name>'
      ),
    },
    request_available: {
      subject: '<title> är klar på <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hej <username>!',
        '',
        '”<title>” finns nu på <server_name>.',
        '<if:available_episodes>Tillgängligt nu: <available_episodes>',
        '</if><if:next_episode>Nästa avsnitt, <next_episode>, kommer <next_episode_time>.',
        '</if>',
        'Mycket nöje!',
        '',
        'Hälsningar <app_name>'
      ),
    },
  },
  da: {
    ...REGRET_TEMPLATES.da,
    ...DECLINED_4K_TEMPLATES.da,
    request_created: {
      subject: 'Nyt ønske: <title> (<type>)',
      body: lines(
        '<logo>',
        '<cover>',
        'Hej!',
        '',
        '<username> har ønsket <type> »<title>« (<year>) i <quality>.',
        '<if:seasons>Sæsoner: <seasons>',
        '</if>',
        '<overview>',
        '',
        'Der er nu <pending_requests> ønske(r), der venter på godkendelse.',
        'Godkend eller afvis her: <link>'
      ),
    },
    request_approved: {
      subject: 'Dit ønske er godkendt: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hej <username>!',
        '',
        'Dit ønske om <type> »<title>« (<year>) er godkendt og downloades til <server_name>.',
        '<if:seasons>Sæsoner: <seasons>',
        '</if>',
        'Du får en ny e-mail, når den er klar til at se.',
        '',
        'Hilsen <app_name>'
      ),
    },
    request_declined: {
      subject: 'Dit ønske blev afvist: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hej <username>!',
        '',
        'Dit ønske om <type> »<title>« (<year>) blev desværre afvist.',
        'Ønsket tæller ikke med i din kvote. Du har <quota_left> ønsker tilbage.',
        '',
        'Hilsen <app_name>'
      ),
    },
    request_available: {
      subject: '<title> er klar på <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hej <username>!',
        '',
        '»<title>« er nu tilgængelig på <server_name>.',
        '<if:available_episodes>Tilgængelig nu: <available_episodes>',
        '</if><if:next_episode>Næste afsnit, <next_episode>, kommer <next_episode_time>.',
        '</if>',
        'God fornøjelse!',
        '',
        'Hilsen <app_name>'
      ),
    },
  },
  fi: {
    ...REGRET_TEMPLATES.fi,
    ...DECLINED_4K_TEMPLATES.fi,
    request_created: {
      subject: 'Uusi toive: <title> (<type>)',
      body: lines(
        '<logo>',
        '<cover>',
        'Hei!',
        '',
        '<username> toivoi nimikettä ”<title>” (<year>, <type>) laadulla <quality>.',
        '<if:seasons>Kaudet: <seasons>',
        '</if>',
        '<overview>',
        '',
        'Hyväksyntää odottaa nyt <pending_requests> toive(tta).',
        'Hyväksy tai hylkää täällä: <link>'
      ),
    },
    request_approved: {
      subject: 'Toiveesi on hyväksytty: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hei <username>!',
        '',
        'Toiveesi ”<title>” (<year>) on hyväksytty, ja se ladataan palvelimelle <server_name>.',
        '<if:seasons>Kaudet: <seasons>',
        '</if>',
        'Saat uuden sähköpostin, kun se on valmis katsottavaksi.',
        '',
        'Terveisin <app_name>'
      ),
    },
    request_declined: {
      subject: 'Toiveesi hylättiin: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hei <username>!',
        '',
        'Valitettavasti toiveesi ”<title>” (<year>) hylättiin.',
        'Se ei kuluta kiintiötäsi. Sinulla on jäljellä <quota_left> toivetta.',
        '',
        'Terveisin <app_name>'
      ),
    },
    request_available: {
      subject: '<title> on valmis palvelimella <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hei <username>!',
        '',
        '”<title>” on nyt saatavilla palvelimella <server_name>.',
        '<if:available_episodes>Saatavilla nyt: <available_episodes>',
        '</if><if:next_episode>Seuraava jakso, <next_episode>, julkaistaan <next_episode_time>.',
        '</if>',
        'Hyvää katseluhetkeä!',
        '',
        'Terveisin <app_name>'
      ),
    },
  },
  de: {
    ...REGRET_TEMPLATES.de,
    ...DECLINED_4K_TEMPLATES.de,
    request_created: {
      subject: 'Neuer Wunsch: <title> (<type>)',
      body: lines(
        '<logo>',
        '<cover>',
        'Hallo!',
        '',
        '<username> wünscht sich „<title>“ (<type>, <year>) in <quality>.',
        '<if:seasons>Staffeln: <seasons>',
        '</if>',
        '<overview>',
        '',
        'Auf Genehmigung warten jetzt <pending_requests> Wünsche.',
        'Genehmige oder lehne hier ab: <link>',
      ),
    },
    request_approved: {
      subject: 'Dein Wunsch wurde genehmigt: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hallo <username>!',
        '',
        'Dein Wunsch „<title>“ (<type>, <year>) wurde genehmigt und wird auf <server_name> heruntergeladen.',
        '<if:seasons>Staffeln: <seasons>',
        '</if>',
        'Du bekommst eine weitere E-Mail, sobald alles bereit ist.',
        '',
        'Viele Grüße, <app_name>',
      ),
    },
    request_declined: {
      subject: 'Dein Wunsch wurde abgelehnt: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hallo <username>!',
        '',
        'Leider wurde dein Wunsch „<title>“ (<type>, <year>) abgelehnt.',
        'Er zählt nicht zu deinem Kontingent. Verbleibende Wünsche: <quota_left>.',
        '',
        'Viele Grüße, <app_name>',
      ),
    },
    request_available: {
      subject: '<title> ist bereit auf <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hallo <username>!',
        '',
        '„<title>“ ist jetzt auf <server_name> verfügbar.',
        '<if:available_episodes>Jetzt verfügbar: <available_episodes>',
        '</if><if:next_episode>Die nächste Folge, <next_episode>, kommt am <next_episode_time>.',
        '</if>',
        'Viel Spaß!',
        '',
        'Viele Grüße, <app_name>',
      ),
    },
  },
  fr: {
    ...REGRET_TEMPLATES.fr,
    ...DECLINED_4K_TEMPLATES.fr,
    request_created: {
      subject: 'Nouveau souhait : <title> (<type>)',
      body: lines(
        '<logo>',
        '<cover>',
        'Bonjour,',
        '',
        '<username> a souhaité « <title> » (<type>, <year>) en <quality>.',
        '<if:seasons>Saisons : <seasons>',
        '</if>',
        '<overview>',
        '',
        'Il y a maintenant <pending_requests> souhait(s) en attente d’approbation.',
        'Approuvez ou refusez ici : <link>',
      ),
    },
    request_approved: {
      subject: 'Votre souhait a été approuvé : <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Bonjour <username>,',
        '',
        'Votre souhait « <title> » (<type>, <year>) a été approuvé et est en cours de téléchargement sur <server_name>.',
        '<if:seasons>Saisons : <seasons>',
        '</if>',
        'Vous recevrez un autre e-mail quand il sera prêt à regarder.',
        '',
        'Cordialement, <app_name>',
      ),
    },
    request_declined: {
      subject: 'Votre souhait a été refusé : <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Bonjour <username>,',
        '',
        'Malheureusement, votre souhait « <title> » (<type>, <year>) a été refusé.',
        'Il ne compte pas dans votre quota. Souhaits restants : <quota_left>.',
        '',
        'Cordialement, <app_name>',
      ),
    },
    request_available: {
      subject: '<title> est prêt sur <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Bonjour <username>,',
        '',
        '« <title> » est maintenant disponible sur <server_name>.',
        '<if:available_episodes>Disponible maintenant : <available_episodes>',
        '</if><if:next_episode>Le prochain épisode, <next_episode>, sera diffusé le <next_episode_time>.',
        '</if>',
        'Bon visionnage !',
        '',
        'Cordialement, <app_name>',
      ),
    },
  },
  es: {
    ...REGRET_TEMPLATES.es,
    ...DECLINED_4K_TEMPLATES.es,
    request_created: {
      subject: 'Nueva solicitud: <title> (<type>)',
      body: lines(
        '<logo>',
        '<cover>',
        '¡Hola!',
        '',
        '<username> ha solicitado «<title>» (<type>, <year>) en <quality>.',
        '<if:seasons>Temporadas: <seasons>',
        '</if>',
        '<overview>',
        '',
        'Ahora hay <pending_requests> solicitud(es) pendiente(s) de aprobación.',
        'Apruébala o recházala aquí: <link>',
      ),
    },
    request_approved: {
      subject: 'Tu solicitud ha sido aprobada: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        '¡Hola, <username>!',
        '',
        'Tu solicitud de «<title>» (<type>, <year>) ha sido aprobada y se está descargando en <server_name>.',
        '<if:seasons>Temporadas: <seasons>',
        '</if>',
        'Recibirás otro correo cuando esté lista para ver.',
        '',
        'Saludos, <app_name>',
      ),
    },
    request_declined: {
      subject: 'Tu solicitud ha sido rechazada: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        '¡Hola, <username>!',
        '',
        'Lamentablemente, tu solicitud de «<title>» (<type>, <year>) ha sido rechazada.',
        'No cuenta para tu cuota. Solicitudes restantes: <quota_left>.',
        '',
        'Saludos, <app_name>',
      ),
    },
    request_available: {
      subject: '<title> ya está listo en <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        '¡Hola, <username>!',
        '',
        '«<title>» ya está disponible en <server_name>.',
        '<if:available_episodes>Disponible ahora: <available_episodes>',
        '</if><if:next_episode>El siguiente episodio, <next_episode>, se emite el <next_episode_time>.',
        '</if>',
        '¡Que lo disfrutes!',
        '',
        'Saludos, <app_name>',
      ),
    },
  },
  it: {
    ...REGRET_TEMPLATES.it,
    ...DECLINED_4K_TEMPLATES.it,
    request_created: {
      subject: 'Nuova richiesta: <title> (<type>)',
      body: lines(
        '<logo>',
        '<cover>',
        'Ciao!',
        '',
        '<username> ha richiesto «<title>» (<type>, <year>) in <quality>.',
        '<if:seasons>Stagioni: <seasons>',
        '</if>',
        '<overview>',
        '',
        'Ora ci sono <pending_requests> richieste in attesa di approvazione.',
        'Approva o rifiuta qui: <link>',
      ),
    },
    request_approved: {
      subject: 'La tua richiesta è stata approvata: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Ciao <username>!',
        '',
        'La tua richiesta per «<title>» (<type>, <year>) è stata approvata e viene scaricata su <server_name>.',
        '<if:seasons>Stagioni: <seasons>',
        '</if>',
        'Riceverai un’altra e-mail quando sarà pronto da guardare.',
        '',
        'Saluti, <app_name>',
      ),
    },
    request_declined: {
      subject: 'La tua richiesta è stata rifiutata: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Ciao <username>!',
        '',
        'Purtroppo la tua richiesta per «<title>» (<type>, <year>) è stata rifiutata.',
        'Non conta per la tua quota. Richieste rimaste: <quota_left>.',
        '',
        'Saluti, <app_name>',
      ),
    },
    request_available: {
      subject: '<title> è pronto su <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Ciao <username>!',
        '',
        '«<title>» è ora disponibile su <server_name>.',
        '<if:available_episodes>Disponibile ora: <available_episodes>',
        '</if><if:next_episode>Il prossimo episodio, <next_episode>, va in onda il <next_episode_time>.',
        '</if>',
        'Buona visione!',
        '',
        'Saluti, <app_name>',
      ),
    },
  },
  pt: {
    ...REGRET_TEMPLATES.pt,
    ...DECLINED_4K_TEMPLATES.pt,
    request_created: {
      subject: 'Novo pedido: <title> (<type>)',
      body: lines(
        '<logo>',
        '<cover>',
        'Olá!',
        '',
        '<username> pediu “<title>” (<type>, <year>) em <quality>.',
        '<if:seasons>Temporadas: <seasons>',
        '</if>',
        '<overview>',
        '',
        'Agora há <pending_requests> pedido(s) aguardando aprovação.',
        'Aprove ou recuse aqui: <link>',
      ),
    },
    request_approved: {
      subject: 'Seu pedido foi aprovado: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Olá, <username>!',
        '',
        'Seu pedido de “<title>” (<type>, <year>) foi aprovado e está sendo baixado para <server_name>.',
        '<if:seasons>Temporadas: <seasons>',
        '</if>',
        'Você vai receber outro e-mail quando estiver pronto para assistir.',
        '',
        'Abraços, <app_name>',
      ),
    },
    request_declined: {
      subject: 'Seu pedido foi recusado: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Olá, <username>!',
        '',
        'Infelizmente, seu pedido de “<title>” (<type>, <year>) foi recusado.',
        'Ele não conta na sua cota. Pedidos restantes: <quota_left>.',
        '',
        'Abraços, <app_name>',
      ),
    },
    request_available: {
      subject: '<title> está pronto em <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Olá, <username>!',
        '',
        '“<title>” já está disponível em <server_name>.',
        '<if:available_episodes>Disponível agora: <available_episodes>',
        '</if><if:next_episode>O próximo episódio, <next_episode>, vai ao ar em <next_episode_time>.',
        '</if>',
        'Bom proveito!',
        '',
        'Abraços, <app_name>',
      ),
    },
  },
  nl: {
    ...REGRET_TEMPLATES.nl,
    ...DECLINED_4K_TEMPLATES.nl,
    request_created: {
      subject: 'Nieuwe wens: <title> (<type>)',
      body: lines(
        '<logo>',
        '<cover>',
        'Hallo!',
        '',
        '<username> wenst ‘<title>’ (<type>, <year>) in <quality>.',
        '<if:seasons>Seizoenen: <seasons>',
        '</if>',
        '<overview>',
        '',
        'Er wachten nu <pending_requests> wens(en) op goedkeuring.',
        'Keur goed of af via: <link>',
      ),
    },
    request_approved: {
      subject: 'Je wens is goedgekeurd: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hallo <username>!',
        '',
        'Je wens ‘<title>’ (<type>, <year>) is goedgekeurd en wordt gedownload naar <server_name>.',
        '<if:seasons>Seizoenen: <seasons>',
        '</if>',
        'Je krijgt nog een e-mail zodra hij klaar is om te kijken.',
        '',
        'Groeten, <app_name>',
      ),
    },
    request_declined: {
      subject: 'Je wens is afgewezen: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hallo <username>!',
        '',
        'Helaas is je wens ‘<title>’ (<type>, <year>) afgewezen.',
        'Hij telt niet mee voor je quotum. Resterende wensen: <quota_left>.',
        '',
        'Groeten, <app_name>',
      ),
    },
    request_available: {
      subject: '<title> staat klaar op <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Hallo <username>!',
        '',
        '‘<title>’ is nu beschikbaar op <server_name>.',
        '<if:available_episodes>Nu beschikbaar: <available_episodes>',
        '</if><if:next_episode>De volgende aflevering, <next_episode>, komt op <next_episode_time>.',
        '</if>',
        'Veel kijkplezier!',
        '',
        'Groeten, <app_name>',
      ),
    },
  },
  pl: {
    ...REGRET_TEMPLATES.pl,
    ...DECLINED_4K_TEMPLATES.pl,
    request_created: {
      subject: 'Nowa prośba: <title> (<type>)',
      body: lines(
        '<logo>',
        '<cover>',
        'Cześć!',
        '',
        '<username> prosi o „<title>” (<type>, <year>) w jakości <quality>.',
        '<if:seasons>Sezony: <seasons>',
        '</if>',
        '<overview>',
        '',
        'Prośby czekające na zatwierdzenie: <pending_requests>.',
        'Zatwierdź lub odrzuć tutaj: <link>',
      ),
    },
    request_approved: {
      subject: 'Twoja prośba została zatwierdzona: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Cześć <username>!',
        '',
        'Twoja prośba o „<title>” (<type>, <year>) została zatwierdzona i trwa pobieranie na <server_name>.',
        '<if:seasons>Sezony: <seasons>',
        '</if>',
        'Dostaniesz kolejny e-mail, gdy będzie gotowe do obejrzenia.',
        '',
        'Pozdrawiamy, <app_name>',
      ),
    },
    request_declined: {
      subject: 'Twoja prośba została odrzucona: <title>',
      body: lines(
        '<logo>',
        '<cover>',
        'Cześć <username>!',
        '',
        'Niestety Twoja prośba o „<title>” (<type>, <year>) została odrzucona.',
        'Nie liczy się do Twojego limitu. Pozostałe prośby: <quota_left>.',
        '',
        'Pozdrawiamy, <app_name>',
      ),
    },
    request_available: {
      subject: '<title> jest gotowe na <server_name>',
      body: lines(
        '<logo>',
        '<cover>',
        'Cześć <username>!',
        '',
        '„<title>” jest już dostępne na <server_name>.',
        '<if:available_episodes>Dostępne teraz: <available_episodes>',
        '</if><if:next_episode>Następny odcinek, <next_episode>, będzie dostępny <next_episode_time>.',
        '</if>',
        'Miłego oglądania!',
        '',
        'Pozdrawiamy, <app_name>',
      ),
    },
  },
};

/** The default templates in a language, all switched on. */
const REASON_LABEL: Texts = {
  en: 'Reason',
  no: 'Årsak',
  sv: 'Orsak',
  da: 'Årsag',
  fi: 'Syy',
  de: 'Grund',
  fr: 'Motif',
  es: 'Motivo',
  it: 'Motivo',
  pt: 'Motivo',
  nl: 'Reden',
  pl: 'Powód',
};

/** Puts the decline reason (when there is one) on the line before the quota line. */
function withReason(body: string, lang: TextLanguage): string {
  if (/<(reason|årsak)>/i.test(body)) return body;
  const block = lang === 'no' ? `<hvis:årsak>${REASON_LABEL.no}: <årsak>\n</hvis>` : `<if:reason>${REASON_LABEL[lang]}: <reason>\n</if>`;
  const lines = body.split('\n');
  const quota = lines.findIndex((l) => /<(quota_left|kvote_igjen)>/.test(l));
  if (quota < 0) return `${body}\n${block}`;
  // The closing tag starts the quota line, so no empty line is left when there is no reason.
  const [open, close] = block.split('\n');
  lines.splice(quota, 1, open, `${close}${lines[quota]}`);
  return lines.join('\n');
}

/** The "Wish declined" templates as they were before the reason line, so they still count as defaults. */
const DECLINED_WITHOUT_REASON = Object.values(TEMPLATES).map((t) => ({ ...t.request_declined }));
for (const lang of Object.keys(TEMPLATES) as TextLanguage[]) {
  const t = TEMPLATES[lang].request_declined;
  TEMPLATES[lang].request_declined = { ...t, body: withReason(t.body, lang) };
}

const MEDIA_LINK_LINE: Texts = {
  en: 'Watch it here',
  no: 'Se den her',
  sv: 'Titta här',
  da: 'Se den her',
  fi: 'Katso tästä',
  de: 'Hier ansehen',
  fr: 'Regarder ici ',
  es: 'Míralo aquí',
  it: 'Guardalo qui',
  pt: 'Assista aqui',
  nl: 'Hier bekijken',
  pl: 'Obejrzyj tutaj',
};

/** Puts the link to the title on the media server (when there is one) after the episode lines of "Wish available". */
function withMediaLink(body: string, lang: TextLanguage): string {
  if (/<(media_link|medielenke)>/i.test(body)) return body;
  const block =
    lang === 'no' ? `<hvis:medielenke>${MEDIA_LINK_LINE.no}: <medielenke>\n</hvis>` : `<if:media_link>${MEDIA_LINK_LINE[lang]}: <media_link>\n</if>`;
  const lines = body.split('\n');
  // The closing tag of the last episode block; the link's block follows it on the same line, as those blocks do.
  const close = lines.map((l) => l.trim()).lastIndexOf(lang === 'no' ? '</hvis>' : '</if>');
  if (close < 0) return `${body}\n${block}`;
  const [open, end] = block.split('\n');
  lines.splice(close, 1, `${lines[close]}${open}`, end);
  return lines.join('\n');
}

/** The "Wish available" templates as they were before the link, so they still count as defaults. */
const AVAILABLE_WITHOUT_LINK = Object.values(TEMPLATES).map((t) => ({ ...t.request_available }));
for (const lang of Object.keys(TEMPLATES) as TextLanguage[]) {
  const t = TEMPLATES[lang].request_available;
  TEMPLATES[lang].request_available = { ...t, body: withMediaLink(t.body, lang) };
}

export function defaultEmailTemplates(lang: LanguageCode): Record<EmailEvent, EmailTemplate> {
  return Object.fromEntries(EMAIL_EVENT_IDS.map((ev) => [ev, { enabled: true, ...TEMPLATES[textLanguage(lang)][ev] }])) as Record<
    EmailEvent,
    EmailTemplate
  >;
}

const normalize = (s: string) => s.replace(/\r\n/g, '\n').trim();

/** True when the template is an unchanged default (in any language, or the Norwegian one from before <cover>). */
export function isDefaultTemplate(event: EmailEvent, template: Pick<EmailTemplate, 'subject' | 'body'>): boolean {
  const candidates = [
    ...(event in LEGACY_NO_TEMPLATES ? [LEGACY_NO_TEMPLATES[event as BaseEvent]] : []),
    ...Object.values(TEMPLATES).map((t) => t[event]),
    ...(event === 'request_declined' ? DECLINED_WITHOUT_REASON : []),
    ...(event === 'request_available' ? AVAILABLE_WITHOUT_LINK : []),
  ];
  return candidates.some((c) => normalize(c.subject) === normalize(template.subject) && normalize(c.body) === normalize(template.body));
}

// --- Example values for the preview in the admin panel ----------------------------------

const SAMPLE_OVERVIEW: Texts = {
  en: 'A widowed father gets help from two friends to raise his three daughters in San Francisco.',
  no: 'En enkefar får hjelp av to venner til å oppdra de tre døtrene sine i San Francisco.',
  sv: 'En änkling får hjälp av två vänner att uppfostra sina tre döttrar i San Francisco.',
  da: 'En enkemand får hjælp af to venner til at opdrage sine tre døtre i San Francisco.',
  fi: 'Leskeksi jäänyt isä saa kahdelta ystävältään apua kolmen tyttärensä kasvattamiseen San Franciscossa.',
  de: 'Ein verwitweter Vater bekommt von zwei Freunden Hilfe, seine drei Töchter in San Francisco großzuziehen.',
  fr: 'Un père veuf reçoit l’aide de deux amis pour élever ses trois filles à San Francisco.',
  es: 'Un padre viudo recibe la ayuda de dos amigos para criar a sus tres hijas en San Francisco.',
  it: 'Un padre vedovo riceve l’aiuto di due amici per crescere le sue tre figlie a San Francisco.',
  pt: 'Um pai viúvo recebe a ajuda de dois amigos para criar as três filhas em São Francisco.',
  nl: 'Een weduwnaar krijgt hulp van twee vrienden bij het opvoeden van zijn drie dochters in San Francisco.',
  pl: 'Owdowiały ojciec dostaje pomoc od dwóch przyjaciół w wychowaniu trzech córek w San Francisco.',
};

const SAMPLE_REASON: Texts = {
  en: 'It is already on the server in another version.',
  no: 'Den finnes allerede på serveren i en annen versjon.',
  sv: 'Den finns redan på servern i en annan version.',
  da: 'Den findes allerede på serveren i en anden version.',
  fi: 'Se on jo palvelimella toisena versiona.',
  de: 'Er ist schon in einer anderen Version auf dem Server.',
  fr: 'Il est déjà sur le serveur dans une autre version.',
  es: 'Ya está en el servidor en otra versión.',
  it: 'È già sul server in un’altra versione.',
  pt: 'Já está no servidor em outra versão.',
  nl: 'Hij staat al in een andere versie op de server.',
  pl: 'Jest już na serwerze w innej wersji.',
};

const SAMPLE_ANSWER: Texts = {
  en: 'No problem, it has been removed.',
  no: 'Helt i orden, den er fjernet.',
  sv: 'Inga problem, den är borttagen.',
  da: 'Helt i orden, den er fjernet.',
  fi: 'Ei hätää, se on poistettu.',
  de: 'Kein Problem, er wurde entfernt.',
  fr: 'Aucun problème, il a été supprimé.',
  es: 'Sin problema, ya se ha eliminado.',
  it: 'Nessun problema, è stato rimosso.',
  pt: 'Sem problema, já foi removido.',
  nl: 'Geen probleem, hij is verwijderd.',
  pl: 'Nie ma problemu, zostało usunięte.',
};

const SAMPLE_GENRES: Texts = {
  en: 'Comedy, Family',
  no: 'Komedie, Familie',
  sv: 'Komedi, Familj',
  da: 'Komedie, Familie',
  fi: 'Komedia, Perhe',
  de: 'Komödie, Familie',
  fr: 'Comédie, Familial',
  es: 'Comedia, Familia',
  it: 'Commedia, Famiglia',
  pt: 'Comédia, Família',
  nl: 'Komedie, Familie',
  pl: 'Komedia, Familijny',
};

/** Example values for the preview, keyed by English macro name. */
export function sampleMacroValues(lang: LanguageCode, hour12 = false): Record<string, string> {
  const w = emailWords(lang);
  return {
    logo: LOGO_TOKEN,
    cover: COVER_TOKEN,
    username: 'astrid_plex',
    email: 'astrid@example.com',
    title: lang === 'no' ? 'Under samme tak' : 'Full House',
    original_title: 'Full House',
    type: w.series,
    year: '1987',
    release_date: formatEmailDate(lang, '1987-09-22T12:00:00Z'),
    genres: SAMPLE_GENRES[textLanguage(lang)],
    overview: SAMPLE_OVERVIEW[textLanguage(lang)],
    seasons: '1, 2',
    reason: SAMPLE_REASON[textLanguage(lang)],
    answer: SAMPLE_ANSWER[textLanguage(lang)],
    quality: w.standard,
    status: w.status.available,
    requested_date: formatEmailDateTime(lang, '2026-11-30T18:12:00', hour12),
    approved_date: formatEmailDateTime(lang, '2026-11-30T18:40:00', hour12),
    available_date: formatEmailDateTime(lang, '2026-11-30T21:45:00', hour12),
    available_episodes: `S01E01–S01E03 (${episodeCount(lang, 3)})`,
    next_episode: `S01E04 ${quoted(lang, 'Dates')}`,
    next_episode_title: 'Dates',
    next_episode_time: formatEmailDateTime(lang, '2026-12-04T21:00:00', hour12),
    quota_left: quotaPhrase(lang, 2, 3, 'month'),
    pending_requests: '2',
    server_name: 'Plex',
    app_name: 'Guiderr',
    link: 'https://media.example.com',
    tmdb_link: 'https://www.themoviedb.org/tv/4313',
    media_link: 'https://app.plex.tv/desktop/#!/server/example/details?key=%2Flibrary%2Fmetadata%2F4313',
    poster_url: 'https://image.tmdb.org/t/p/w342/example.jpg',
  };
}

// --- Rendering -------------------------------------------------------------------------

/** Every accepted macro name (English and Norwegian, lower case) → English name. */
const MACRO_ALIASES = new Map<string, string>(
  EMAIL_MACROS.flatMap((m) => [
    [m.name, m.name],
    [m.no.toLowerCase(), m.name],
  ])
);

/** Whether a template uses a macro, by its English or Norwegian name, also only in an <if:…> block. */
export function usesMacro(template: string, name: string): boolean {
  const macro = EMAIL_MACROS.find((m) => m.name === name);
  const names = [name, macro?.no].filter(Boolean).join('|');
  return new RegExp(`<(?:(?:hvis|if|hvisikke|ifnot):)?(?:${names})>`, 'iu').test(template);
}

export function renderTemplate(template: string, values: Record<string, string | undefined>): string {
  const lookup = (name: string) => {
    const key = name.toLowerCase();
    return (values[MACRO_ALIASES.get(key) ?? key] ?? '').trim();
  };
  let out = template
    .replace(/<(hvis|if):([\p{L}\p{N}_]+)>([\s\S]*?)<\/\1>/giu, (_m, _kw: string, name: string, inner: string) => (lookup(name) ? inner : ''))
    .replace(/<(hvisikke|ifnot):([\p{L}\p{N}_]+)>([\s\S]*?)<\/\1>/giu, (_m, _kw: string, name: string, inner: string) =>
      lookup(name) ? '' : inner
    );
  out = out.replace(/<([\p{L}\p{N}_]+)>/gu, (match, name: string) => {
    const key = name.toLowerCase();
    return MACRO_ALIASES.has(key) || key in values ? lookup(key) : match;
  });
  // Tidy up blank lines left by empty macros/blocks.
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export interface EmailImages {
  /** Source for <logo>: "cid:…" for an attached image when sending, a data URL in the preview. */
  logo?: string;
  /** Source for <cover>, the same way. */
  cover?: string;
}

const IMAGE_STYLES = {
  logo: 'display:block;max-width:240px;max-height:90px;border:0;margin:0 0 16px',
  cover: 'display:block;width:154px;max-width:45%;height:auto;border:0;border-radius:6px;margin:0 0 16px',
};

/** Plain text → simple HTML e-mail (escaped, line breaks kept, links clickable, images for <logo> and <cover>). */
export function textToHtml(text: string, images: EmailImages = {}): string {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let html = escaped.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
  for (const [token, src, style] of [
    [LOGO_TOKEN, images.logo, IMAGE_STYLES.logo],
    [COVER_TOKEN, images.cover, IMAGE_STYLES.cover],
  ] as const) {
    const img = src ? `<img src="${src.replace(/"/g, '&quot;')}" alt="" style="${style}">` : '';
    // An image on its own line should not leave an extra line break after it.
    html = html.split(`${token}\n`).join(token).split(token).join(img);
  }
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#1a1a1a">${html.replace(/\n/g, '<br>')}</div>`;
}

/** The plain-text part of an e-mail: <logo> and <cover> have no text form. */
export function textWithoutImages(text: string): string {
  return text
    .split(LOGO_TOKEN)
    .join('')
    .split(COVER_TOKEN)
    .join('')
    .replace(/^\s*\n/, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
