#!/usr/bin/env bash
# Guiderr installer for Linux.
#
#   curl -fsSL https://raw.githubusercontent.com/Emigrante/guiderr/main/install.sh | sudo bash
#
# Detects the Linux distribution (or lets you choose it), installs Guiderr with Docker or as a Node.js
# service, and can set up Nginx, Apache or Caddy in front of it, with HTTPS from Let's Encrypt.
# Run it again to update. Run with --help for all options.
# The messages are plain text: an apostrophe such as the one in Let’s Encrypt is meant literally.
# shellcheck disable=SC1112
set -euo pipefail

REPO_URL="https://github.com/Emigrante/guiderr"
RAW_URL="https://raw.githubusercontent.com/Emigrante/guiderr/main"
IMAGE="ghcr.io/emigrante/guiderr:latest"
NODE_DIST="https://nodejs.org/dist/latest-v24.x"
NODE_PRIVATE_DIR="/usr/local/lib/guiderr-node"
SERVICE_USER="guiderr"
CONTAINER_UID="1000"   # the image runs as the user "node"

METHOD=""        # docker | node
DISTRO=""        # debian | fedora | rhel | arch | suse | alpine
WEBSERVER=""     # none | nginx | apache | caddy
DOMAIN=""
EMAIL=""
HTTPS=""         # yes | no
PORT=""
INSTALL_DIR="/opt/guiderr"
TIMEZONE=""
UI_LANG=""       # en | en-US | no | sv | da | fi | de | fr | es | it | pt | nl | pl
ASSUME_YES=0
DRY_RUN=0
UPDATE_ONLY=0
SHOW_HELP=0
BAD_OPTION=""
OS_RELEASE="${GUIDERR_OS_RELEASE:-/etc/os-release}"
ORIGINAL_ARGS=("$@")

# --- Output -----------------------------------------------------------------

if [ -t 1 ]; then
  BOLD=$'\e[1m'; DIM=$'\e[2m'; RED=$'\e[31m'; GREEN=$'\e[32m'; YELLOW=$'\e[33m'; BLUE=$'\e[34m'; RESET=$'\e[0m'
else
  BOLD=""; DIM=""; RED=""; GREEN=""; YELLOW=""; BLUE=""; RESET=""
fi
step() { printf '\n%s==>%s %s%s%s\n' "$BLUE" "$RESET" "$BOLD" "$*" "$RESET"; }
info() { printf '    %s\n' "$*"; }
ok() { printf '    %s✓%s %s\n' "$GREEN" "$RESET" "$*"; }
warn() { printf '    %s!%s %s\n' "$YELLOW" "$RESET" "$*" >&2; }
die() { printf '\n%s%s%s %s\n' "$RED" "$(msg error)" "$RESET" "$*" >&2; exit 1; }
# para TEXT: a longer text, wrapped and indented like info.
para() { printf '%s\n' "$*" | fold -s -w 96 | sed 's/^/    /'; }
# text_width TEXT: the number of characters, also where the locale is C and ${#TEXT} counts bytes (ó, ł, ä …)
text_width() { local LC_ALL=C s="$1"; s="${s//[$'\x80'-$'\xbf']/}"; printf '%s' "${#s}"; }

# --- Languages ----------------------------------------------------------------
# The installer speaks the language chosen at the start, and Guiderr gets it as its system language
# (GUIDERR_LANGUAGE). The texts are in the message catalogue at the end of this section.

LANG_CODES=(en en-US da de es fr it nl no pl pt "fi" sv)
lang_name() {
  case "$1" in
    en) echo "English (UK)" ;; en-US) echo "English (US)" ;; da) echo "Dansk" ;; de) echo "Deutsch" ;;
    es) echo "Español" ;; fr) echo "Français" ;; it) echo "Italiano" ;; nl) echo "Nederlands" ;;
    no) echo "Norsk" ;; pl) echo "Polski" ;; pt) echo "Português (Brasil)" ;; fi) echo "Suomi" ;; sv) echo "Svenska" ;;
  esac
}

# parse_lang VALUE: a language code from "de", "pt-BR", "en_US.UTF-8" or "nb_NO"; empty when unknown.
parse_lang() {
  local value="${1%%[.@]*}" base region
  value="${value//_/-}"
  base="${value%%-*}"; base="${base,,}"
  region=""; [[ "$value" == *-* ]] && region="${value#*-}" && region="${region^^}"
  case "$base" in
    en) if [ "$region" = "US" ]; then echo en-US; else echo en; fi ;;
    no | nb | nn) echo no ;;
    sv | da | fi | de | fr | es | it | pt | nl | pl) echo "$base" ;;
    *) echo "" ;;
  esac
}

detect_lang() {
  local v lang languages="${LANGUAGE:-}"
  for v in "${LC_ALL:-}" "${LC_MESSAGES:-}" "${LANG:-}" "${languages%%:*}"; do
    [ -n "$v" ] || continue
    lang="$(parse_lang "$v")"
    if [ -n "$lang" ]; then echo "$lang"; return; fi
  done
  echo en
}

declare -A M=()
# msg KEY [ARGS…]: the text for KEY in the chosen language, with %s filled in from ARGS.
msg() {
  local format="${M[$1]:-$1}"
  shift
  # shellcheck disable=SC2059
  printf -- "$format" "$@"
}

load_messages() {
  M=()
  msgs_en
  case "$UI_LANG" in
    no) msgs_no ;; sv) msgs_sv ;; da) msgs_da ;; fi) msgs_fi ;; de) msgs_de ;; fr) msgs_fr ;;
    es) msgs_es ;; it) msgs_it ;; pt) msgs_pt ;; nl) msgs_nl ;; pl) msgs_pl ;;
  esac
}

# >>> Message catalogue: English first; the other languages replace its texts.
msgs_en() {
  M[error]='Error:'
  M[title]='Guiderr installer'
  M[yes_default]='[Y/n]'
  M[no_default]='[y/N]'
  M[yes_letters]=''
  M[default_mark]='(default)'
  M[choose_prompt]='Choose 1-%s'
  M[opt_lang]='Unknown language for --lang: %s. Use one of: %s'
  M[opt_unknown]='Unknown option: %s'
  M[opt_method]='--method must be docker or node'
  M[opt_distro]='--distro must be debian, fedora, rhel, arch, suse or alpine'
  M[opt_webserver]='--webserver must be none, nginx, apache or caddy'
  M[opt_port]='--port must be a number from 1 to 65535'
  M[not_linux]='This installer is for Linux. See %s for other systems.'
  M[need_root]='Run the installer as root, e.g.: %s'
  M[no_curl]='curl is missing. Install it first (e.g. apt install curl, dnf install curl or apk add curl).'
  M[service_fail]='Could not enable the service %s; start it yourself.'
  M[step_language]='Language'
  M[language_question]='Which language should the installer and Guiderr use?'
  M[language_ok]='Language: %s'
  M[language_saved]='Saved the language (%s) in %s'
  M[language_admin_note]='Guiderr keeps the system language already chosen under Admin → Settings. Change it there if you want another one.'
  M[dry_run]='Dry run: nothing is changed.'
  M[step_distro]='Linux distribution'
  M[detected]='Detected: %s'
  M[is_right]='Is that right?'
  M[no_distro_yes]='Could not detect the distribution. Use --distro.'
  M[no_distro]='Could not detect the distribution (%s).'
  M[which_linux]='Which kind of Linux is this?'
  M[distro_debian]='Debian, Ubuntu, Linux Mint, Raspberry Pi OS or another Debian-based system'
  M[distro_list]='%s or %s'
  M[using_family]='Using the %s family'
  M[step_existing]='Existing installation'
  M[already_installed]='Guiderr is already installed in %s (%s).'
  M[only_update]='Only update it to the newest version?'
  M[no_installation]='No installation found in %s. Use --dir, or leave out --update to install.'
  M[step_method]='How Guiderr runs'
  M[docker_x86_only]='The Docker image is built for x86_64 and 64-bit ARM only, and this machine is %s.'
  M[install_with]='Install Guiderr with'
  M[method_docker]='Docker (recommended): the ready-made image, easy to update'
  M[method_node]='Node.js: from source, as a system service'
  M[docker_arch]='The Docker image only exists for x86_64 and 64-bit ARM (this is %s). Use --method node.'
  M[arm32]='Guiderr needs a 64-bit system, and this one is 32-bit (%s). A Raspberry Pi 3, 4, 5 or Zero 2 W can run the 64-bit version of Raspberry Pi OS: install that, and run the script again.'
  M[alpine_docker]='On Alpine, use Docker (--method docker).'
  M[node_systemd]='The Node.js install needs systemd. Use Docker instead.'
  M[method_ok]='Method: %s'
  M[ask_port]='Port for Guiderr'
  M[port_number]='The port must be a number.'
  M[ask_timezone]='Time zone'
  M[step_webserver]='Web server (reverse proxy)'
  M[webserver_info]='A web server in front of Guiderr gives it a domain name and HTTPS. Without one, Guiderr is reached directly on port %s, which is fine at home.'
  M[webserver_found]='Found on this server: %s'
  M[webserver_question]='Web server'
  M[webserver_none]='None: open Guiderr directly on %s'
  M[webserver_caddy]='Caddy (HTTPS set up automatically)'
  M[domain_needed]='--domain is needed with --webserver %s.'
  M[ask_domain]='Domain name for Guiderr (e.g. %s)'
  M[bad_domain]='That does not look like a domain name: %s'
  M[https_info]='HTTPS needs the domain to point at this server and ports 80 and 443 open from the internet.'
  M[https_question]='Set up HTTPS with a free Let'\''s Encrypt certificate?'
  M[ask_email]='E-mail for Let'\''s Encrypt (expiry notices)'
  M[no_email]='No e-mail given; HTTPS is skipped. Run certbot later.'
  M[other_webserver]='%s is running too. Only one web server can use ports 80 and 443.'
  M[step_summary]='Summary'
  M[sum_distro]='Distribution:'
  M[sum_method]='Method:'
  M[sum_folder]='Folder:'
  M[sum_port]='Port:'
  M[sum_timezone]='Time zone:'
  M[sum_language]='Language:'
  M[sum_webserver]='Web server:'
  M[sum_none]='none'
  M[sum_webserver_for]='%s for %s (HTTPS: %s)'
  M[install_now]='Install now?'
  M[cancelled]='Cancelled.'
  M[docker_present]='Docker and Docker Compose are installed'
  M[step_install_docker]='Installing Docker'
  M[no_codename]='Could not find the release name for the Docker repository. Install Docker yourself and run the installer again.'
  M[no_compose]='Docker Compose did not install. Install it and run the installer again.'
  M[docker_installed]='Docker is installed'
  M[step_guiderr_docker]='Installing Guiderr (Docker)'
  M[keep_compose]='Keeping your docker-compose.yml'
  M[step_start]='Starting the newest Guiderr'
  M[runs_container]='Guiderr runs as the container Guiderr (%s)'
  M[node_present]='Node.js %s is installed'
  M[node_present_in]='Node.js %s is installed in %s'
  M[step_node]='Installing Node.js %s in %s'
  M[node_no_build]='No Node.js build for %s.'
  M[node_not_found]='Could not find Node.js for %s.'
  M[node_checksum]='The Node.js download did not match its checksum.'
  M[step_tools]='Installing tools'
  M[step_guiderr_node]='Installing Guiderr (Node.js)'
  M[dir_not_empty]='%s is not empty. Choose another folder with --dir.'
  M[runs_service]='Guiderr runs as the service guiderr'
  M[step_build]='Building the newest Guiderr'
  M[step_setup]='Setting up %s'
  M[step_certbot]='Installing Certbot'
  M[certbot_failed]='Certbot could not be installed. Set up HTTPS yourself later.'
  M[cert_ok]='HTTPS certificate for %s'
  M[cert_failed]='The certificate failed. Check that %s points at this server and that ports 80 and 443 are open,'
  M[cert_retry]='then run: %s'
  M[caddy_https]='Caddy gets the HTTPS certificate for %s by itself'
  M[firewall_opened]='Opened port(s) %s in %s'
  M[firewall_none]='No active firewall found (firewalld or ufw).'
  M[health_ok]='Guiderr answers on port %s'
  M[health_failed]='Guiderr did not answer within two minutes. Check the log (see below).'
  M[docker_missing]='Docker is missing.'
  M[updated]='Guiderr is updated.'
  M[updated_text]='The administrator sees what is new the first time they sign in.'
  M[step_firewall]='Firewall'
  M[installed]='Guiderr is installed.'
  M[open_url]='Open %s, sign in and choose Plex, Jellyfin or Emby.'
  M[first_admin]='The first account to sign in becomes the administrator.'
  M[files]='Files:'
  M[log]='Log:'
  M[update]='Update:'
  M[update_how]='run the installer again, or: %s'
  M[https_not_set]='HTTPS is not set up yet; see the messages above.'
  M[usage]='Guiderr installer

Usage: install.sh [options]
       curl -fsSL %s/install.sh | sudo bash -s -- [options]

Without options the installer asks for everything it needs and suggests sensible defaults.

Options:
  --lang CODE              Language for the installer and Guiderr: en (UK), en-US, da, de, es, fr,
                           it, nl, no, pl, pt, fi or sv (default: asked, suggested from the system)
  --method docker|node     Run Guiderr in Docker (default) or as a Node.js service
  --distro NAME            Skip detection: debian, fedora, rhel, arch, suse or alpine
  --webserver NAME         Reverse proxy in front of Guiderr: none, nginx, apache or caddy
  --domain NAME            Domain name for the web server, e.g. media.example.com
  --email ADDRESS          E-mail for Let'\''s Encrypt (Nginx and Apache)
  --no-https               Do not set up HTTPS
  --port PORT              Port Guiderr listens on (default 3000)
  --dir PATH               Install folder (default /opt/guiderr)
  --timezone ZONE          Time zone, e.g. Europe/Oslo (default: the server'\''s)
  --update                 Only update an existing installation to the newest version
  -y, --yes                Do not ask; use the options given and defaults for the rest
  --dry-run                Show what would be done without changing anything
  -h, --help               Show this help'
}

msgs_no() {
  M[error]='Feil:'
  M[title]='Guiderr-installasjon'
  M[yes_default]='[J/n]'
  M[no_default]='[j/N]'
  M[yes_letters]='Jj'
  M[default_mark]='(standard)'
  M[choose_prompt]='Velg 1-%s'
  M[opt_lang]='Ukjent språk for --lang: %s. Bruk ett av: %s'
  M[opt_unknown]='Ukjent valg: %s'
  M[opt_method]='--method må være docker eller node'
  M[opt_distro]='--distro må være debian, fedora, rhel, arch, suse eller alpine'
  M[opt_webserver]='--webserver må være none, nginx, apache eller caddy'
  M[opt_port]='--port må være et tall fra 1 til 65535'
  M[not_linux]='Dette installasjonsskriptet er for Linux. Se %s for andre systemer.'
  M[need_root]='Kjør installasjonen som root, f.eks.: %s'
  M[no_curl]='curl mangler. Installer det først (f.eks. apt install curl, dnf install curl eller apk add curl).'
  M[service_fail]='Kunne ikke aktivere tjenesten %s; start den selv.'
  M[step_language]='Språk'
  M[language_question]='Hvilket språk skal installasjonen og Guiderr bruke?'
  M[language_ok]='Språk: %s'
  M[language_saved]='Lagret språket (%s) i %s'
  M[language_admin_note]='Guiderr beholder systemspråket som allerede er valgt under Adminpanel → Innstillinger. Endre det der hvis du vil ha et annet.'
  M[dry_run]='Prøvekjøring: ingenting blir endret.'
  M[step_distro]='Linux-distribusjon'
  M[detected]='Fant: %s'
  M[is_right]='Stemmer det?'
  M[no_distro_yes]='Fant ikke ut hvilken distribusjon dette er. Bruk --distro.'
  M[no_distro]='Fant ikke ut hvilken distribusjon dette er (%s).'
  M[which_linux]='Hva slags Linux er dette?'
  M[distro_debian]='Debian, Ubuntu, Linux Mint, Raspberry Pi OS eller et annet Debian-basert system'
  M[distro_list]='%s eller %s'
  M[using_family]='Bruker %s-familien'
  M[step_existing]='Eksisterende installasjon'
  M[already_installed]='Guiderr er allerede installert i %s (%s).'
  M[only_update]='Bare oppdatere til nyeste versjon?'
  M[no_installation]='Fant ingen installasjon i %s. Bruk --dir, eller dropp --update for å installere.'
  M[step_method]='Hvordan Guiderr kjører'
  M[docker_x86_only]='Docker-imaget er bare bygget for x86_64 og 64-biters ARM, og denne maskinen er %s.'
  M[install_with]='Installer Guiderr med'
  M[method_docker]='Docker (anbefalt): ferdig image, lett å oppdatere'
  M[method_node]='Node.js: fra kildekoden, som systemtjeneste'
  M[docker_arch]='Docker-imaget finnes bare for x86_64 og 64-biters ARM (dette er %s). Bruk --method node.'
  M[arm32]='Guiderr trenger et 64-biters system, og dette er 32-biters (%s). Raspberry Pi 3, 4, 5 og Zero 2 W kan kjøre 64-biters Raspberry Pi OS: installer det, og kjør skriptet på nytt.'
  M[alpine_docker]='På Alpine må du bruke Docker (--method docker).'
  M[node_systemd]='Node.js-installasjonen trenger systemd. Bruk Docker i stedet.'
  M[method_ok]='Metode: %s'
  M[ask_port]='Port for Guiderr'
  M[port_number]='Porten må være et tall.'
  M[ask_timezone]='Tidssone'
  M[step_webserver]='Webserver (reverse proxy)'
  M[webserver_info]='En webserver foran Guiderr gir den et domenenavn og HTTPS. Uten en når du Guiderr direkte på port %s, som er helt greit hjemme.'
  M[webserver_found]='Funnet på denne serveren: %s'
  M[webserver_question]='Webserver'
  M[webserver_none]='Ingen: åpne Guiderr direkte på %s'
  M[webserver_caddy]='Caddy (HTTPS settes opp automatisk)'
  M[domain_needed]='--domain trengs med --webserver %s.'
  M[ask_domain]='Domenenavn for Guiderr (f.eks. %s)'
  M[bad_domain]='Det ser ikke ut som et domenenavn: %s'
  M[https_info]='HTTPS krever at domenet peker på denne serveren og at port 80 og 443 er åpne fra internett.'
  M[https_question]='Sette opp HTTPS med et gratis sertifikat fra Let’s Encrypt?'
  M[ask_email]='E-post for Let’s Encrypt (varsler om utløp)'
  M[no_email]='Ingen e-post oppgitt; HTTPS hoppes over. Kjør certbot senere.'
  M[other_webserver]='%s kjører også. Bare én webserver kan bruke port 80 og 443.'
  M[step_summary]='Oppsummering'
  M[sum_distro]='Distribusjon:'
  M[sum_method]='Metode:'
  M[sum_folder]='Mappe:'
  M[sum_port]='Port:'
  M[sum_timezone]='Tidssone:'
  M[sum_language]='Språk:'
  M[sum_webserver]='Webserver:'
  M[sum_none]='ingen'
  M[sum_webserver_for]='%s for %s (HTTPS: %s)'
  M[install_now]='Installere nå?'
  M[cancelled]='Avbrutt.'
  M[docker_present]='Docker og Docker Compose er installert'
  M[step_install_docker]='Installerer Docker'
  M[no_codename]='Fant ikke versjonsnavnet til Docker-repoet. Installer Docker selv og kjør installasjonen på nytt.'
  M[no_compose]='Docker Compose ble ikke installert. Installer det og kjør installasjonen på nytt.'
  M[docker_installed]='Docker er installert'
  M[step_guiderr_docker]='Installerer Guiderr (Docker)'
  M[keep_compose]='Beholder docker-compose.yml-filen din'
  M[step_start]='Starter nyeste Guiderr'
  M[runs_container]='Guiderr kjører som containeren Guiderr (%s)'
  M[node_present]='Node.js %s er installert'
  M[node_present_in]='Node.js %s er installert i %s'
  M[step_node]='Installerer Node.js %s i %s'
  M[node_no_build]='Ingen Node.js-versjon for %s.'
  M[node_not_found]='Fant ikke Node.js for %s.'
  M[node_checksum]='Nedlastingen av Node.js stemte ikke med sjekksummen.'
  M[step_tools]='Installerer verktøy'
  M[step_guiderr_node]='Installerer Guiderr (Node.js)'
  M[dir_not_empty]='%s er ikke tom. Velg en annen mappe med --dir.'
  M[runs_service]='Guiderr kjører som tjenesten guiderr'
  M[step_build]='Bygger nyeste Guiderr'
  M[step_setup]='Setter opp %s'
  M[step_certbot]='Installerer Certbot'
  M[certbot_failed]='Certbot kunne ikke installeres. Sett opp HTTPS selv senere.'
  M[cert_ok]='HTTPS-sertifikat for %s'
  M[cert_failed]='Sertifikatet feilet. Sjekk at %s peker på denne serveren og at port 80 og 443 er åpne,'
  M[cert_retry]='og kjør så: %s'
  M[caddy_https]='Caddy henter HTTPS-sertifikatet for %s selv'
  M[firewall_opened]='Åpnet port %s i %s'
  M[firewall_none]='Fant ingen aktiv brannmur (firewalld eller ufw).'
  M[health_ok]='Guiderr svarer på port %s'
  M[health_failed]='Guiderr svarte ikke innen to minutter. Sjekk loggen (se under).'
  M[docker_missing]='Docker mangler.'
  M[updated]='Guiderr er oppdatert.'
  M[updated_text]='Administratoren ser hva som er nytt første gang de logger inn.'
  M[step_firewall]='Brannmur'
  M[installed]='Guiderr er installert.'
  M[open_url]='Åpne %s, logg inn og velg Plex, Jellyfin eller Emby.'
  M[first_admin]='Den første kontoen som logger inn, blir administrator.'
  M[files]='Filer:'
  M[log]='Logg:'
  M[update]='Oppdater:'
  M[update_how]='kjør installasjonen på nytt, eller: %s'
  M[https_not_set]='HTTPS er ikke satt opp ennå; se meldingene over.'
  M[usage]='Guiderr-installasjon

Bruk: install.sh [valg]
      curl -fsSL %s/install.sh | sudo bash -s -- [valg]

Uten valg spør installasjonen om alt den trenger og foreslår fornuftige standardverdier.

Valg:
  --lang CODE              Språk for installasjonen og Guiderr: en (UK), en-US, da, de, es, fr,
                           it, nl, no, pl, pt, fi eller sv (standard: spørres, foreslått fra systemet)
  --method docker|node     Kjør Guiderr i Docker (standard) eller som Node.js-tjeneste
  --distro NAME            Hopp over gjenkjenning: debian, fedora, rhel, arch, suse eller alpine
  --webserver NAME         Reverse proxy foran Guiderr: none, nginx, apache eller caddy
  --domain NAME            Domenenavn for webserveren, f.eks. media.example.com
  --email ADDRESS          E-post for Let’s Encrypt (Nginx og Apache)
  --no-https               Ikke sett opp HTTPS
  --port PORT              Porten Guiderr lytter på (standard 3000)
  --dir PATH               Installasjonsmappe (standard /opt/guiderr)
  --timezone ZONE          Tidssone, f.eks. Europe/Oslo (standard: serverens)
  --update                 Bare oppdater en eksisterende installasjon til nyeste versjon
  -y, --yes                Ikke spør; bruk valgene som er gitt og standardverdier for resten
  --dry-run                Vis hva som ville blitt gjort, uten å endre noe
  -h, --help               Vis denne hjelpen'
}

msgs_sv() {
  M[error]='Fel:'
  M[title]='Guiderr-installation'
  M[yes_default]='[J/n]'
  M[no_default]='[j/N]'
  M[yes_letters]='Jj'
  M[default_mark]='(standard)'
  M[choose_prompt]='Välj 1-%s'
  M[opt_lang]='Okänt språk för --lang: %s. Använd ett av: %s'
  M[opt_unknown]='Okänt alternativ: %s'
  M[opt_method]='--method måste vara docker eller node'
  M[opt_distro]='--distro måste vara debian, fedora, rhel, arch, suse eller alpine'
  M[opt_webserver]='--webserver måste vara none, nginx, apache eller caddy'
  M[opt_port]='--port måste vara ett tal från 1 till 65535'
  M[not_linux]='Det här installationsskriptet är för Linux. Se %s för andra system.'
  M[need_root]='Kör installationen som root, t.ex.: %s'
  M[no_curl]='curl saknas. Installera det först (t.ex. apt install curl, dnf install curl eller apk add curl).'
  M[service_fail]='Kunde inte aktivera tjänsten %s; starta den själv.'
  M[step_language]='Språk'
  M[language_question]='Vilket språk ska installationen och Guiderr använda?'
  M[language_ok]='Språk: %s'
  M[language_saved]='Sparade språket (%s) i %s'
  M[language_admin_note]='Guiderr behåller systemspråket som redan är valt under Adminpanel → Inställningar. Ändra det där om du vill ha ett annat.'
  M[dry_run]='Testkörning: ingenting ändras.'
  M[step_distro]='Linux-distribution'
  M[detected]='Hittade: %s'
  M[is_right]='Stämmer det?'
  M[no_distro_yes]='Kunde inte avgöra vilken distribution det här är. Använd --distro.'
  M[no_distro]='Kunde inte avgöra vilken distribution det här är (%s).'
  M[which_linux]='Vilken sorts Linux är det här?'
  M[distro_debian]='Debian, Ubuntu, Linux Mint, Raspberry Pi OS eller ett annat Debian-baserat system'
  M[distro_list]='%s eller %s'
  M[using_family]='Använder %s-familjen'
  M[step_existing]='Befintlig installation'
  M[already_installed]='Guiderr är redan installerat i %s (%s).'
  M[only_update]='Bara uppdatera till senaste versionen?'
  M[no_installation]='Hittade ingen installation i %s. Använd --dir, eller ta bort --update för att installera.'
  M[step_method]='Hur Guiderr körs'
  M[docker_x86_only]='Docker-avbildningen är bara byggd för x86_64 och 64-bitars ARM, och den här datorn är %s.'
  M[install_with]='Installera Guiderr med'
  M[method_docker]='Docker (rekommenderas): färdig avbildning, lätt att uppdatera'
  M[method_node]='Node.js: från källkoden, som systemtjänst'
  M[docker_arch]='Docker-avbildningen finns bara för x86_64 och 64-bitars ARM (det här är %s). Använd --method node.'
  M[arm32]='Guiderr behöver ett 64-bitars system, och det här är 32-bitars (%s). Raspberry Pi 3, 4, 5 och Zero 2 W kan köra 64-bitars Raspberry Pi OS: installera det och kör skriptet igen.'
  M[alpine_docker]='På Alpine måste du använda Docker (--method docker).'
  M[node_systemd]='Node.js-installationen kräver systemd. Använd Docker i stället.'
  M[method_ok]='Metod: %s'
  M[ask_port]='Port för Guiderr'
  M[port_number]='Porten måste vara ett tal.'
  M[ask_timezone]='Tidszon'
  M[step_webserver]='Webbserver (omvänd proxy)'
  M[webserver_info]='En webbserver framför Guiderr ger det ett domännamn och HTTPS. Utan en når du Guiderr direkt på port %s, vilket fungerar bra hemma.'
  M[webserver_found]='Hittades på den här servern: %s'
  M[webserver_question]='Webbserver'
  M[webserver_none]='Ingen: öppna Guiderr direkt på %s'
  M[webserver_caddy]='Caddy (HTTPS ställs in automatiskt)'
  M[domain_needed]='--domain behövs med --webserver %s.'
  M[ask_domain]='Domännamn för Guiderr (t.ex. %s)'
  M[bad_domain]='Det ser inte ut som ett domännamn: %s'
  M[https_info]='HTTPS kräver att domänen pekar på den här servern och att port 80 och 443 är öppna från internet.'
  M[https_question]='Ställa in HTTPS med ett gratis certifikat från Let’s Encrypt?'
  M[ask_email]='E-post för Let’s Encrypt (meddelanden om utgång)'
  M[no_email]='Ingen e-post angiven; HTTPS hoppas över. Kör certbot senare.'
  M[other_webserver]='%s körs också. Bara en webbserver kan använda port 80 och 443.'
  M[step_summary]='Sammanfattning'
  M[sum_distro]='Distribution:'
  M[sum_method]='Metod:'
  M[sum_folder]='Mapp:'
  M[sum_port]='Port:'
  M[sum_timezone]='Tidszon:'
  M[sum_language]='Språk:'
  M[sum_webserver]='Webbserver:'
  M[sum_none]='ingen'
  M[sum_webserver_for]='%s för %s (HTTPS: %s)'
  M[install_now]='Installera nu?'
  M[cancelled]='Avbrutet.'
  M[docker_present]='Docker och Docker Compose är installerade'
  M[step_install_docker]='Installerar Docker'
  M[no_codename]='Hittade inte versionsnamnet för Docker-förrådet. Installera Docker själv och kör installationen igen.'
  M[no_compose]='Docker Compose installerades inte. Installera det och kör installationen igen.'
  M[docker_installed]='Docker är installerat'
  M[step_guiderr_docker]='Installerar Guiderr (Docker)'
  M[keep_compose]='Behåller din docker-compose.yml'
  M[step_start]='Startar senaste Guiderr'
  M[runs_container]='Guiderr körs som containern Guiderr (%s)'
  M[node_present]='Node.js %s är installerat'
  M[node_present_in]='Node.js %s är installerat i %s'
  M[step_node]='Installerar Node.js %s i %s'
  M[node_no_build]='Ingen Node.js-version för %s.'
  M[node_not_found]='Hittade inte Node.js för %s.'
  M[node_checksum]='Nedladdningen av Node.js stämde inte med kontrollsumman.'
  M[step_tools]='Installerar verktyg'
  M[step_guiderr_node]='Installerar Guiderr (Node.js)'
  M[dir_not_empty]='%s är inte tom. Välj en annan mapp med --dir.'
  M[runs_service]='Guiderr körs som tjänsten guiderr'
  M[step_build]='Bygger senaste Guiderr'
  M[step_setup]='Ställer in %s'
  M[step_certbot]='Installerar Certbot'
  M[certbot_failed]='Certbot kunde inte installeras. Ställ in HTTPS själv senare.'
  M[cert_ok]='HTTPS-certifikat för %s'
  M[cert_failed]='Certifikatet misslyckades. Kontrollera att %s pekar på den här servern och att port 80 och 443 är öppna,'
  M[cert_retry]='och kör sedan: %s'
  M[caddy_https]='Caddy hämtar HTTPS-certifikatet för %s själv'
  M[firewall_opened]='Öppnade port %s i %s'
  M[firewall_none]='Hittade ingen aktiv brandvägg (firewalld eller ufw).'
  M[health_ok]='Guiderr svarar på port %s'
  M[health_failed]='Guiderr svarade inte inom två minuter. Kontrollera loggen (se nedan).'
  M[docker_missing]='Docker saknas.'
  M[updated]='Guiderr är uppdaterat.'
  M[updated_text]='Administratören ser vad som är nytt första gången hen loggar in.'
  M[step_firewall]='Brandvägg'
  M[installed]='Guiderr är installerat.'
  M[open_url]='Öppna %s, logga in och välj Plex, Jellyfin eller Emby.'
  M[first_admin]='Det första kontot som loggar in blir administratör.'
  M[files]='Filer:'
  M[log]='Logg:'
  M[update]='Uppdatera:'
  M[update_how]='kör installationen igen, eller: %s'
  M[https_not_set]='HTTPS är inte inställt än; se meddelandena ovan.'
  M[usage]='Guiderr-installation

Användning: install.sh [alternativ]
            curl -fsSL %s/install.sh | sudo bash -s -- [alternativ]

Utan alternativ frågar installationen efter allt den behöver och föreslår rimliga standardvärden.

Alternativ:
  --lang CODE              Språk för installationen och Guiderr: en (UK), en-US, da, de, es, fr,
                           it, nl, no, pl, pt, fi eller sv (standard: frågas, föreslås från systemet)
  --method docker|node     Kör Guiderr i Docker (standard) eller som Node.js-tjänst
  --distro NAME            Hoppa över identifieringen: debian, fedora, rhel, arch, suse eller alpine
  --webserver NAME         Omvänd proxy framför Guiderr: none, nginx, apache eller caddy
  --domain NAME            Domännamn för webbservern, t.ex. media.example.com
  --email ADDRESS          E-post för Let’s Encrypt (Nginx och Apache)
  --no-https               Ställ inte in HTTPS
  --port PORT              Porten Guiderr lyssnar på (standard 3000)
  --dir PATH               Installationsmapp (standard /opt/guiderr)
  --timezone ZONE          Tidszon, t.ex. Europe/Stockholm (standard: serverns)
  --update                 Uppdatera bara en befintlig installation till senaste versionen
  -y, --yes                Fråga inte; använd de angivna alternativen och standardvärden för resten
  --dry-run                Visa vad som skulle göras, utan att ändra något
  -h, --help               Visa den här hjälpen'
}

msgs_da() {
  M[error]='Fejl:'
  M[title]='Guiderr-installation'
  M[yes_default]='[J/n]'
  M[no_default]='[j/N]'
  M[yes_letters]='Jj'
  M[default_mark]='(standard)'
  M[choose_prompt]='Vælg 1-%s'
  M[opt_lang]='Ukendt sprog til --lang: %s. Brug et af: %s'
  M[opt_unknown]='Ukendt tilvalg: %s'
  M[opt_method]='--method skal være docker eller node'
  M[opt_distro]='--distro skal være debian, fedora, rhel, arch, suse eller alpine'
  M[opt_webserver]='--webserver skal være none, nginx, apache eller caddy'
  M[opt_port]='--port skal være et tal fra 1 til 65535'
  M[not_linux]='Dette installationsscript er til Linux. Se %s for andre systemer.'
  M[need_root]='Kør installationen som root, f.eks.: %s'
  M[no_curl]='curl mangler. Installér det først (f.eks. apt install curl, dnf install curl eller apk add curl).'
  M[service_fail]='Kunne ikke aktivere tjenesten %s; start den selv.'
  M[step_language]='Sprog'
  M[language_question]='Hvilket sprog skal installationen og Guiderr bruge?'
  M[language_ok]='Sprog: %s'
  M[language_saved]='Gemte sproget (%s) i %s'
  M[language_admin_note]='Guiderr beholder systemsproget, der allerede er valgt under Adminpanel → Indstillinger. Skift det der, hvis du vil have et andet.'
  M[dry_run]='Prøvekørsel: intet bliver ændret.'
  M[step_distro]='Linux-distribution'
  M[detected]='Fundet: %s'
  M[is_right]='Er det rigtigt?'
  M[no_distro_yes]='Kunne ikke finde ud af, hvilken distribution det er. Brug --distro.'
  M[no_distro]='Kunne ikke finde ud af, hvilken distribution det er (%s).'
  M[which_linux]='Hvilken slags Linux er det?'
  M[distro_debian]='Debian, Ubuntu, Linux Mint, Raspberry Pi OS eller et andet Debian-baseret system'
  M[distro_list]='%s eller %s'
  M[using_family]='Bruger %s-familien'
  M[step_existing]='Eksisterende installation'
  M[already_installed]='Guiderr er allerede installeret i %s (%s).'
  M[only_update]='Bare opdatere til den nyeste version?'
  M[no_installation]='Fandt ingen installation i %s. Brug --dir, eller udelad --update for at installere.'
  M[step_method]='Hvordan Guiderr kører'
  M[docker_x86_only]='Docker-imaget er kun bygget til x86_64 og 64-bit ARM, og denne maskine er %s.'
  M[install_with]='Installér Guiderr med'
  M[method_docker]='Docker (anbefalet): færdigt image, nemt at opdatere'
  M[method_node]='Node.js: fra kildekoden, som systemtjeneste'
  M[docker_arch]='Docker-imaget findes kun til x86_64 og 64-bit ARM (dette er %s). Brug --method node.'
  M[arm32]='Guiderr kræver et 64-bit system, og dette er 32-bit (%s). Raspberry Pi 3, 4, 5 og Zero 2 W kan køre 64-bit Raspberry Pi OS: installer det, og kør scriptet igen.'
  M[alpine_docker]='På Alpine skal du bruge Docker (--method docker).'
  M[node_systemd]='Node.js-installationen kræver systemd. Brug Docker i stedet.'
  M[method_ok]='Metode: %s'
  M[ask_port]='Port til Guiderr'
  M[port_number]='Porten skal være et tal.'
  M[ask_timezone]='Tidszone'
  M[step_webserver]='Webserver (reverse proxy)'
  M[webserver_info]='En webserver foran Guiderr giver den et domænenavn og HTTPS. Uden en når du Guiderr direkte på port %s, hvilket er fint derhjemme.'
  M[webserver_found]='Fundet på denne server: %s'
  M[webserver_question]='Webserver'
  M[webserver_none]='Ingen: åbn Guiderr direkte på %s'
  M[webserver_caddy]='Caddy (HTTPS sættes op automatisk)'
  M[domain_needed]='--domain er påkrævet med --webserver %s.'
  M[ask_domain]='Domænenavn til Guiderr (f.eks. %s)'
  M[bad_domain]='Det ligner ikke et domænenavn: %s'
  M[https_info]='HTTPS kræver, at domænet peger på denne server, og at port 80 og 443 er åbne fra internettet.'
  M[https_question]='Sætte HTTPS op med et gratis certifikat fra Let’s Encrypt?'
  M[ask_email]='E-mail til Let’s Encrypt (besked om udløb)'
  M[no_email]='Ingen e-mail angivet; HTTPS springes over. Kør certbot senere.'
  M[other_webserver]='%s kører også. Kun én webserver kan bruge port 80 og 443.'
  M[step_summary]='Oversigt'
  M[sum_distro]='Distribution:'
  M[sum_method]='Metode:'
  M[sum_folder]='Mappe:'
  M[sum_port]='Port:'
  M[sum_timezone]='Tidszone:'
  M[sum_language]='Sprog:'
  M[sum_webserver]='Webserver:'
  M[sum_none]='ingen'
  M[sum_webserver_for]='%s til %s (HTTPS: %s)'
  M[install_now]='Installér nu?'
  M[cancelled]='Afbrudt.'
  M[docker_present]='Docker og Docker Compose er installeret'
  M[step_install_docker]='Installerer Docker'
  M[no_codename]='Kunne ikke finde versionsnavnet til Docker-repoet. Installér Docker selv, og kør installationen igen.'
  M[no_compose]='Docker Compose blev ikke installeret. Installér det, og kør installationen igen.'
  M[docker_installed]='Docker er installeret'
  M[step_guiderr_docker]='Installerer Guiderr (Docker)'
  M[keep_compose]='Beholder din docker-compose.yml'
  M[step_start]='Starter den nyeste Guiderr'
  M[runs_container]='Guiderr kører som containeren Guiderr (%s)'
  M[node_present]='Node.js %s er installeret'
  M[node_present_in]='Node.js %s er installeret i %s'
  M[step_node]='Installerer Node.js %s i %s'
  M[node_no_build]='Ingen Node.js-version til %s.'
  M[node_not_found]='Kunne ikke finde Node.js til %s.'
  M[node_checksum]='Downloaden af Node.js passede ikke med kontrolsummen.'
  M[step_tools]='Installerer værktøjer'
  M[step_guiderr_node]='Installerer Guiderr (Node.js)'
  M[dir_not_empty]='%s er ikke tom. Vælg en anden mappe med --dir.'
  M[runs_service]='Guiderr kører som tjenesten guiderr'
  M[step_build]='Bygger den nyeste Guiderr'
  M[step_setup]='Sætter %s op'
  M[step_certbot]='Installerer Certbot'
  M[certbot_failed]='Certbot kunne ikke installeres. Sæt selv HTTPS op senere.'
  M[cert_ok]='HTTPS-certifikat til %s'
  M[cert_failed]='Certifikatet fejlede. Tjek, at %s peger på denne server, og at port 80 og 443 er åbne,'
  M[cert_retry]='og kør så: %s'
  M[caddy_https]='Caddy henter selv HTTPS-certifikatet til %s'
  M[firewall_opened]='Åbnede port %s i %s'
  M[firewall_none]='Fandt ingen aktiv firewall (firewalld eller ufw).'
  M[health_ok]='Guiderr svarer på port %s'
  M[health_failed]='Guiderr svarede ikke inden for to minutter. Tjek loggen (se nedenfor).'
  M[docker_missing]='Docker mangler.'
  M[updated]='Guiderr er opdateret.'
  M[updated_text]='Administratoren ser, hvad der er nyt, første gang de logger ind.'
  M[step_firewall]='Firewall'
  M[installed]='Guiderr er installeret.'
  M[open_url]='Åbn %s, log ind, og vælg Plex, Jellyfin eller Emby.'
  M[first_admin]='Den første konto, der logger ind, bliver administrator.'
  M[files]='Filer:'
  M[log]='Log:'
  M[update]='Opdatér:'
  M[update_how]='kør installationen igen, eller: %s'
  M[https_not_set]='HTTPS er ikke sat op endnu; se beskederne ovenfor.'
  M[usage]='Guiderr-installation

Brug: install.sh [tilvalg]
      curl -fsSL %s/install.sh | sudo bash -s -- [tilvalg]

Uden tilvalg spørger installationen om alt, hvad den har brug for, og foreslår fornuftige standardværdier.

Tilvalg:
  --lang CODE              Sprog for installationen og Guiderr: en (UK), en-US, da, de, es, fr,
                           it, nl, no, pl, pt, fi eller sv (standard: spørges, foreslået fra systemet)
  --method docker|node     Kør Guiderr i Docker (standard) eller som Node.js-tjeneste
  --distro NAME            Spring genkendelsen over: debian, fedora, rhel, arch, suse eller alpine
  --webserver NAME         Reverse proxy foran Guiderr: none, nginx, apache eller caddy
  --domain NAME            Domænenavn til webserveren, f.eks. media.example.com
  --email ADDRESS          E-mail til Let’s Encrypt (Nginx og Apache)
  --no-https               Sæt ikke HTTPS op
  --port PORT              Porten Guiderr lytter på (standard 3000)
  --dir PATH               Installationsmappe (standard /opt/guiderr)
  --timezone ZONE          Tidszone, f.eks. Europe/Copenhagen (standard: serverens)
  --update                 Opdatér kun en eksisterende installation til den nyeste version
  -y, --yes                Spørg ikke; brug de angivne tilvalg og standardværdier for resten
  --dry-run                Vis, hvad der ville blive gjort, uden at ændre noget
  -h, --help               Vis denne hjælp'
}

msgs_fi() {
  M[error]='Virhe:'
  M[title]='Guiderr-asennus'
  M[yes_default]='[K/e]'
  M[no_default]='[k/E]'
  M[yes_letters]='Kk'
  M[default_mark]='(oletus)'
  M[choose_prompt]='Valitse 1-%s'
  M[opt_lang]='Tuntematon kieli valitsimelle --lang: %s. Käytä jotain näistä: %s'
  M[opt_unknown]='Tuntematon valitsin: %s'
  M[opt_method]='--method-arvon on oltava docker tai node'
  M[opt_distro]='--distro-arvon on oltava debian, fedora, rhel, arch, suse tai alpine'
  M[opt_webserver]='--webserver-arvon on oltava none, nginx, apache tai caddy'
  M[opt_port]='--port-arvon on oltava luku väliltä 1–65535'
  M[not_linux]='Tämä asennusohjelma on Linuxille. Muut järjestelmät: %s'
  M[need_root]='Suorita asennus root-käyttäjänä, esim.: %s'
  M[no_curl]='curl puuttuu. Asenna se ensin (esim. apt install curl, dnf install curl tai apk add curl).'
  M[service_fail]='Palvelua %s ei voitu ottaa käyttöön; käynnistä se itse.'
  M[step_language]='Kieli'
  M[language_question]='Mitä kieltä asennuksen ja Guiderrin pitäisi käyttää?'
  M[language_ok]='Kieli: %s'
  M[language_saved]='Kieli (%s) tallennettiin tiedostoon %s'
  M[language_admin_note]='Guiderr säilyttää järjestelmän kielen, joka on jo valittu kohdassa Hallintapaneeli → Asetukset. Vaihda se siellä, jos haluat toisen.'
  M[dry_run]='Kuivaharjoitus: mitään ei muuteta.'
  M[step_distro]='Linux-jakelu'
  M[detected]='Tunnistettu: %s'
  M[is_right]='Onko tämä oikein?'
  M[no_distro_yes]='Jakelua ei tunnistettu. Käytä valitsinta --distro.'
  M[no_distro]='Jakelua ei tunnistettu (%s).'
  M[which_linux]='Millainen Linux tämä on?'
  M[distro_debian]='Debian, Ubuntu, Linux Mint, Raspberry Pi OS tai muu Debian-pohjainen järjestelmä'
  M[distro_list]='%s tai %s'
  M[using_family]='Käytetään %s-perhettä'
  M[step_existing]='Olemassa oleva asennus'
  M[already_installed]='Guiderr on jo asennettu kansioon %s (%s).'
  M[only_update]='Päivitetäänkö vain uusimpaan versioon?'
  M[no_installation]='Kansiosta %s ei löytynyt asennusta. Käytä valitsinta --dir, tai jätä --update pois asentaaksesi.'
  M[step_method]='Miten Guiderr ajetaan'
  M[docker_x86_only]='Docker-levykuva on tehty vain x86_64:lle ja 64-bittiselle ARMille, ja tämä kone on %s.'
  M[install_with]='Asenna Guiderr käyttäen'
  M[method_docker]='Docker (suositeltu): valmis levykuva, helppo päivittää'
  M[method_node]='Node.js: lähdekoodista, järjestelmäpalveluna'
  M[docker_arch]='Docker-levykuva on olemassa vain x86_64:lle ja 64-bittiselle ARMille (tämä on %s). Käytä valitsinta --method node.'
  M[arm32]='Guiderr tarvitsee 64-bittisen järjestelmän, ja tämä on 32-bittinen (%s). Raspberry Pi 3, 4, 5 ja Zero 2 W voivat käyttää 64-bittistä Raspberry Pi OS:ää: asenna se ja aja skripti uudelleen.'
  M[alpine_docker]='Käytä Alpinessa Dockeria (--method docker).'
  M[node_systemd]='Node.js-asennus vaatii systemd:n. Käytä Dockeria sen sijaan.'
  M[method_ok]='Tapa: %s'
  M[ask_port]='Guiderrin portti'
  M[port_number]='Portin on oltava luku.'
  M[ask_timezone]='Aikavyöhyke'
  M[step_webserver]='Verkkopalvelin (käänteinen välityspalvelin)'
  M[webserver_info]='Guiderrin edessä oleva verkkopalvelin antaa sille verkkotunnuksen ja HTTPS:n. Ilman sitä Guiderriin pääsee suoraan portista %s, mikä riittää hyvin kotona.'
  M[webserver_found]='Löytyi tältä palvelimelta: %s'
  M[webserver_question]='Verkkopalvelin'
  M[webserver_none]='Ei mitään: avaa Guiderr suoraan osoitteessa %s'
  M[webserver_caddy]='Caddy (HTTPS määritetään automaattisesti)'
  M[domain_needed]='--domain tarvitaan, kun käytetään --webserver %s.'
  M[ask_domain]='Guiderrin verkkotunnus (esim. %s)'
  M[bad_domain]='Tämä ei näytä verkkotunnukselta: %s'
  M[https_info]='HTTPS vaatii, että verkkotunnus osoittaa tähän palvelimeen ja portit 80 ja 443 ovat auki internetiin.'
  M[https_question]='Määritetäänkö HTTPS ilmaisella Let’s Encrypt -varmenteella?'
  M[ask_email]='Sähköposti Let’s Encryptille (ilmoitukset vanhenemisesta)'
  M[no_email]='Sähköpostia ei annettu; HTTPS ohitetaan. Aja certbot myöhemmin.'
  M[other_webserver]='Myös %s on käynnissä. Vain yksi verkkopalvelin voi käyttää portteja 80 ja 443.'
  M[step_summary]='Yhteenveto'
  M[sum_distro]='Jakelu:'
  M[sum_method]='Tapa:'
  M[sum_folder]='Kansio:'
  M[sum_port]='Portti:'
  M[sum_timezone]='Aikavyöhyke:'
  M[sum_language]='Kieli:'
  M[sum_webserver]='Verkkopalvelin:'
  M[sum_none]='ei mitään'
  M[sum_webserver_for]='%s, %s (HTTPS: %s)'
  M[install_now]='Asennetaanko nyt?'
  M[cancelled]='Keskeytetty.'
  M[docker_present]='Docker ja Docker Compose on asennettu'
  M[step_install_docker]='Asennetaan Docker'
  M[no_codename]='Docker-ohjelmistolähteen julkaisunimeä ei löytynyt. Asenna Docker itse ja aja asennus uudelleen.'
  M[no_compose]='Docker Compose ei asentunut. Asenna se ja aja asennus uudelleen.'
  M[docker_installed]='Docker on asennettu'
  M[step_guiderr_docker]='Asennetaan Guiderr (Docker)'
  M[keep_compose]='docker-compose.yml säilytetään'
  M[step_start]='Käynnistetään uusin Guiderr'
  M[runs_container]='Guiderr toimii Guiderr-säiliönä (%s)'
  M[node_present]='Node.js %s on asennettu'
  M[node_present_in]='Node.js %s on asennettu kansioon %s'
  M[step_node]='Asennetaan Node.js %s kansioon %s'
  M[node_no_build]='Node.js-versiota ei ole alustalle %s.'
  M[node_not_found]='Node.js:ää ei löytynyt alustalle %s.'
  M[node_checksum]='Ladattu Node.js ei vastannut tarkistussummaa.'
  M[step_tools]='Asennetaan työkalut'
  M[step_guiderr_node]='Asennetaan Guiderr (Node.js)'
  M[dir_not_empty]='%s ei ole tyhjä. Valitse toinen kansio valitsimella --dir.'
  M[runs_service]='Guiderr toimii guiderr-palveluna'
  M[step_build]='Käännetään uusin Guiderr'
  M[step_setup]='Määritetään %s'
  M[step_certbot]='Asennetaan Certbot'
  M[certbot_failed]='Certbotia ei voitu asentaa. Määritä HTTPS itse myöhemmin.'
  M[cert_ok]='HTTPS-varmenne: %s'
  M[cert_failed]='Varmenteen haku epäonnistui. Tarkista, että %s osoittaa tähän palvelimeen ja että portit 80 ja 443 ovat auki,'
  M[cert_retry]='ja aja sitten: %s'
  M[caddy_https]='Caddy hakee HTTPS-varmenteen osoitteelle %s itse'
  M[firewall_opened]='Avattiin portit %s palomuurissa %s'
  M[firewall_none]='Aktiivista palomuuria ei löytynyt (firewalld tai ufw).'
  M[health_ok]='Guiderr vastaa portissa %s'
  M[health_failed]='Guiderr ei vastannut kahden minuutin kuluessa. Tarkista loki (katso alta).'
  M[docker_missing]='Docker puuttuu.'
  M[updated]='Guiderr on päivitetty.'
  M[updated_text]='Ylläpitäjä näkee uutuudet, kun hän kirjautuu ensimmäisen kerran sisään.'
  M[step_firewall]='Palomuuri'
  M[installed]='Guiderr on asennettu.'
  M[open_url]='Avaa %s, kirjaudu sisään ja valitse Plex, Jellyfin tai Emby.'
  M[first_admin]='Ensimmäisenä kirjautuvasta tilistä tulee ylläpitäjä.'
  M[files]='Tiedostot:'
  M[log]='Loki:'
  M[update]='Päivitys:'
  M[update_how]='aja asennus uudelleen, tai: %s'
  M[https_not_set]='HTTPS:ää ei ole vielä määritetty; katso viestit yllä.'
  M[usage]='Guiderr-asennus

Käyttö: install.sh [valitsimet]
        curl -fsSL %s/install.sh | sudo bash -s -- [valitsimet]

Ilman valitsimia asennus kysyy kaiken tarvitsemansa ja ehdottaa järkeviä oletuksia.

Valitsimet:
  --lang CODE              Asennuksen ja Guiderrin kieli: en (UK), en-US, da, de, es, fr,
                           it, nl, no, pl, pt, fi tai sv (oletus: kysytään, ehdotus järjestelmästä)
  --method docker|node     Aja Guiderr Dockerissa (oletus) tai Node.js-palveluna
  --distro NAME            Ohita tunnistus: debian, fedora, rhel, arch, suse tai alpine
  --webserver NAME         Käänteinen välityspalvelin Guiderrin edessä: none, nginx, apache tai caddy
  --domain NAME            Verkkopalvelimen verkkotunnus, esim. media.example.com
  --email ADDRESS          Sähköposti Let’s Encryptille (Nginx ja Apache)
  --no-https               Älä määritä HTTPS:ää
  --port PORT              Portti, jota Guiderr kuuntelee (oletus 3000)
  --dir PATH               Asennuskansio (oletus /opt/guiderr)
  --timezone ZONE          Aikavyöhyke, esim. Europe/Helsinki (oletus: palvelimen)
  --update                 Päivitä vain olemassa oleva asennus uusimpaan versioon
  -y, --yes                Älä kysy; käytä annettuja valitsimia ja oletuksia muille
  --dry-run                Näytä, mitä tehtäisiin, muuttamatta mitään
  -h, --help               Näytä tämä ohje'
}

msgs_de() {
  M[error]='Fehler:'
  M[title]='Guiderr-Installation'
  M[yes_default]='[J/n]'
  M[no_default]='[j/N]'
  M[yes_letters]='Jj'
  M[default_mark]='(Standard)'
  M[choose_prompt]='Wähle 1-%s'
  M[opt_lang]='Unbekannte Sprache für --lang: %s. Verwende eine von: %s'
  M[opt_unknown]='Unbekannte Option: %s'
  M[opt_method]='--method muss docker oder node sein'
  M[opt_distro]='--distro muss debian, fedora, rhel, arch, suse oder alpine sein'
  M[opt_webserver]='--webserver muss none, nginx, apache oder caddy sein'
  M[opt_port]='--port muss eine Zahl von 1 bis 65535 sein'
  M[not_linux]='Dieses Installationsskript ist für Linux. Andere Systeme: siehe %s'
  M[need_root]='Führe die Installation als root aus, z. B.: %s'
  M[no_curl]='curl fehlt. Installiere es zuerst (z. B. apt install curl, dnf install curl oder apk add curl).'
  M[service_fail]='Der Dienst %s konnte nicht aktiviert werden; starte ihn selbst.'
  M[step_language]='Sprache'
  M[language_question]='Welche Sprache sollen die Installation und Guiderr verwenden?'
  M[language_ok]='Sprache: %s'
  M[language_saved]='Sprache (%s) in %s gespeichert'
  M[language_admin_note]='Guiderr behält die Systemsprache, die unter Admin → Einstellungen bereits gewählt ist. Ändere sie dort, wenn du eine andere möchtest.'
  M[dry_run]='Probelauf: Es wird nichts geändert.'
  M[step_distro]='Linux-Distribution'
  M[detected]='Erkannt: %s'
  M[is_right]='Stimmt das?'
  M[no_distro_yes]='Die Distribution wurde nicht erkannt. Verwende --distro.'
  M[no_distro]='Die Distribution wurde nicht erkannt (%s).'
  M[which_linux]='Welches Linux ist das?'
  M[distro_debian]='Debian, Ubuntu, Linux Mint, Raspberry Pi OS oder ein anderes Debian-basiertes System'
  M[distro_list]='%s oder %s'
  M[using_family]='Verwende die %s-Familie'
  M[step_existing]='Bestehende Installation'
  M[already_installed]='Guiderr ist bereits in %s installiert (%s).'
  M[only_update]='Nur auf die neueste Version aktualisieren?'
  M[no_installation]='Keine Installation in %s gefunden. Verwende --dir, oder lass --update weg, um zu installieren.'
  M[step_method]='Wie Guiderr läuft'
  M[docker_x86_only]='Das Docker-Image gibt es nur für x86_64 und 64-Bit-ARM, und dieser Rechner ist %s.'
  M[install_with]='Guiderr installieren mit'
  M[method_docker]='Docker (empfohlen): fertiges Image, leicht zu aktualisieren'
  M[method_node]='Node.js: aus dem Quellcode, als Systemdienst'
  M[docker_arch]='Das Docker-Image gibt es nur für x86_64 und 64-Bit-ARM (dies ist %s). Verwende --method node.'
  M[arm32]='Guiderr braucht ein 64-Bit-System, und dieses ist 32-Bit (%s). Ein Raspberry Pi 3, 4, 5 oder Zero 2 W kann die 64-Bit-Version von Raspberry Pi OS nutzen: Installiere sie und starte das Skript erneut.'
  M[alpine_docker]='Verwende auf Alpine Docker (--method docker).'
  M[node_systemd]='Die Node.js-Installation braucht systemd. Verwende stattdessen Docker.'
  M[method_ok]='Methode: %s'
  M[ask_port]='Port für Guiderr'
  M[port_number]='Der Port muss eine Zahl sein.'
  M[ask_timezone]='Zeitzone'
  M[step_webserver]='Webserver (Reverse Proxy)'
  M[webserver_info]='Ein Webserver vor Guiderr gibt ihm einen Domainnamen und HTTPS. Ohne ihn erreichst du Guiderr direkt über Port %s, was zu Hause völlig reicht.'
  M[webserver_found]='Auf diesem Server gefunden: %s'
  M[webserver_question]='Webserver'
  M[webserver_none]='Keiner: Guiderr direkt über %s öffnen'
  M[webserver_caddy]='Caddy (HTTPS wird automatisch eingerichtet)'
  M[domain_needed]='--domain wird mit --webserver %s benötigt.'
  M[ask_domain]='Domainname für Guiderr (z. B. %s)'
  M[bad_domain]='Das sieht nicht wie ein Domainname aus: %s'
  M[https_info]='Für HTTPS muss die Domain auf diesen Server zeigen und die Ports 80 und 443 müssen aus dem Internet erreichbar sein.'
  M[https_question]='HTTPS mit einem kostenlosen Zertifikat von Let’s Encrypt einrichten?'
  M[ask_email]='E-Mail für Let’s Encrypt (Hinweise zum Ablauf)'
  M[no_email]='Keine E-Mail angegeben; HTTPS wird übersprungen. Führe certbot später aus.'
  M[other_webserver]='%s läuft ebenfalls. Nur ein Webserver kann die Ports 80 und 443 nutzen.'
  M[step_summary]='Zusammenfassung'
  M[sum_distro]='Distribution:'
  M[sum_method]='Methode:'
  M[sum_folder]='Ordner:'
  M[sum_port]='Port:'
  M[sum_timezone]='Zeitzone:'
  M[sum_language]='Sprache:'
  M[sum_webserver]='Webserver:'
  M[sum_none]='keiner'
  M[sum_webserver_for]='%s für %s (HTTPS: %s)'
  M[install_now]='Jetzt installieren?'
  M[cancelled]='Abgebrochen.'
  M[docker_present]='Docker und Docker Compose sind installiert'
  M[step_install_docker]='Docker wird installiert'
  M[no_codename]='Der Versionsname für das Docker-Repository wurde nicht gefunden. Installiere Docker selbst und starte die Installation erneut.'
  M[no_compose]='Docker Compose wurde nicht installiert. Installiere es und starte die Installation erneut.'
  M[docker_installed]='Docker ist installiert'
  M[step_guiderr_docker]='Guiderr wird installiert (Docker)'
  M[keep_compose]='Deine docker-compose.yml bleibt erhalten'
  M[step_start]='Das neueste Guiderr wird gestartet'
  M[runs_container]='Guiderr läuft als Container Guiderr (%s)'
  M[node_present]='Node.js %s ist installiert'
  M[node_present_in]='Node.js %s ist in %s installiert'
  M[step_node]='Node.js %s wird in %s installiert'
  M[node_no_build]='Kein Node.js-Build für %s.'
  M[node_not_found]='Node.js für %s wurde nicht gefunden.'
  M[node_checksum]='Der Node.js-Download passt nicht zur Prüfsumme.'
  M[step_tools]='Werkzeuge werden installiert'
  M[step_guiderr_node]='Guiderr wird installiert (Node.js)'
  M[dir_not_empty]='%s ist nicht leer. Wähle mit --dir einen anderen Ordner.'
  M[runs_service]='Guiderr läuft als Dienst guiderr'
  M[step_build]='Das neueste Guiderr wird gebaut'
  M[step_setup]='%s wird eingerichtet'
  M[step_certbot]='Certbot wird installiert'
  M[certbot_failed]='Certbot konnte nicht installiert werden. Richte HTTPS später selbst ein.'
  M[cert_ok]='HTTPS-Zertifikat für %s'
  M[cert_failed]='Das Zertifikat ist fehlgeschlagen. Prüfe, ob %s auf diesen Server zeigt und die Ports 80 und 443 offen sind,'
  M[cert_retry]='und führe dann aus: %s'
  M[caddy_https]='Caddy holt das HTTPS-Zertifikat für %s selbst'
  M[firewall_opened]='Port(s) %s in %s geöffnet'
  M[firewall_none]='Keine aktive Firewall gefunden (firewalld oder ufw).'
  M[health_ok]='Guiderr antwortet auf Port %s'
  M[health_failed]='Guiderr hat nicht innerhalb von zwei Minuten geantwortet. Sieh ins Log (siehe unten).'
  M[docker_missing]='Docker fehlt.'
  M[updated]='Guiderr ist aktualisiert.'
  M[updated_text]='Der Admin sieht die Neuerungen bei der ersten Anmeldung.'
  M[step_firewall]='Firewall'
  M[installed]='Guiderr ist installiert.'
  M[open_url]='Öffne %s, melde dich an und wähle Plex, Jellyfin oder Emby.'
  M[first_admin]='Das erste Konto, das sich anmeldet, wird Administrator.'
  M[files]='Dateien:'
  M[log]='Log:'
  M[update]='Update:'
  M[update_how]='starte die Installation erneut, oder: %s'
  M[https_not_set]='HTTPS ist noch nicht eingerichtet; siehe die Meldungen oben.'
  M[usage]='Guiderr-Installation

Verwendung: install.sh [Optionen]
            curl -fsSL %s/install.sh | sudo bash -s -- [Optionen]

Ohne Optionen fragt die Installation nach allem, was sie braucht, und schlägt sinnvolle Standardwerte vor.

Optionen:
  --lang CODE              Sprache für die Installation und Guiderr: en (UK), en-US, da, de, es, fr,
                           it, nl, no, pl, pt, fi oder sv (Standard: wird gefragt, Vorschlag vom System)
  --method docker|node     Guiderr in Docker (Standard) oder als Node.js-Dienst betreiben
  --distro NAME            Erkennung überspringen: debian, fedora, rhel, arch, suse oder alpine
  --webserver NAME         Reverse Proxy vor Guiderr: none, nginx, apache oder caddy
  --domain NAME            Domainname für den Webserver, z. B. media.example.com
  --email ADDRESS          E-Mail für Let’s Encrypt (Nginx und Apache)
  --no-https               Kein HTTPS einrichten
  --port PORT              Port, auf dem Guiderr lauscht (Standard 3000)
  --dir PATH               Installationsordner (Standard /opt/guiderr)
  --timezone ZONE          Zeitzone, z. B. Europe/Berlin (Standard: die des Servers)
  --update                 Nur eine bestehende Installation auf die neueste Version aktualisieren
  -y, --yes                Nicht fragen; die angegebenen Optionen und für den Rest Standardwerte verwenden
  --dry-run                Zeigen, was getan würde, ohne etwas zu ändern
  -h, --help               Diese Hilfe anzeigen'
}

msgs_fr() {
  M[error]='Erreur :'
  M[title]='Installation de Guiderr'
  M[yes_default]='[O/n]'
  M[no_default]='[o/N]'
  M[yes_letters]='Oo'
  M[default_mark]='(par défaut)'
  M[choose_prompt]='Choisissez 1-%s'
  M[opt_lang]='Langue inconnue pour --lang : %s. Utilisez l’une de : %s'
  M[opt_unknown]='Option inconnue : %s'
  M[opt_method]='--method doit valoir docker ou node'
  M[opt_distro]='--distro doit valoir debian, fedora, rhel, arch, suse ou alpine'
  M[opt_webserver]='--webserver doit valoir none, nginx, apache ou caddy'
  M[opt_port]='--port doit être un nombre de 1 à 65535'
  M[not_linux]='Ce programme d’installation est pour Linux. Pour les autres systèmes, voir %s'
  M[need_root]='Lancez l’installation en tant que root, par ex. : %s'
  M[no_curl]='curl est absent. Installez-le d’abord (par ex. apt install curl, dnf install curl ou apk add curl).'
  M[service_fail]='Impossible d’activer le service %s ; démarrez-le vous-même.'
  M[step_language]='Langue'
  M[language_question]='Quelle langue l’installation et Guiderr doivent-ils utiliser ?'
  M[language_ok]='Langue : %s'
  M[language_saved]='Langue (%s) enregistrée dans %s'
  M[language_admin_note]='Guiderr conserve la langue du système déjà choisie dans Admin → Paramètres. Changez-la là si vous en voulez une autre.'
  M[dry_run]='Simulation : rien n’est modifié.'
  M[step_distro]='Distribution Linux'
  M[detected]='Détectée : %s'
  M[is_right]='Est-ce correct ?'
  M[no_distro_yes]='Impossible de détecter la distribution. Utilisez --distro.'
  M[no_distro]='Impossible de détecter la distribution (%s).'
  M[which_linux]='De quel type de Linux s’agit-il ?'
  M[distro_debian]='Debian, Ubuntu, Linux Mint, Raspberry Pi OS ou un autre système basé sur Debian'
  M[distro_list]='%s ou %s'
  M[using_family]='Famille utilisée : %s'
  M[step_existing]='Installation existante'
  M[already_installed]='Guiderr est déjà installé dans %s (%s).'
  M[only_update]='Seulement mettre à jour vers la dernière version ?'
  M[no_installation]='Aucune installation trouvée dans %s. Utilisez --dir, ou retirez --update pour installer.'
  M[step_method]='Mode de fonctionnement de Guiderr'
  M[docker_x86_only]='L’image Docker n’existe que pour x86_64 et ARM 64 bits, et cette machine est en %s.'
  M[install_with]='Installer Guiderr avec'
  M[method_docker]='Docker (recommandé) : l’image prête à l’emploi, facile à mettre à jour'
  M[method_node]='Node.js : depuis le code source, comme service système'
  M[docker_arch]='L’image Docker n’existe que pour x86_64 et ARM 64 bits (ici : %s). Utilisez --method node.'
  M[arm32]='Guiderr a besoin d’un système 64 bits, et celui-ci est en 32 bits (%s). Un Raspberry Pi 3, 4, 5 ou Zero 2 W accepte la version 64 bits de Raspberry Pi OS : installez-la, puis relancez le script.'
  M[alpine_docker]='Sur Alpine, utilisez Docker (--method docker).'
  M[node_systemd]='L’installation Node.js nécessite systemd. Utilisez plutôt Docker.'
  M[method_ok]='Méthode : %s'
  M[ask_port]='Port de Guiderr'
  M[port_number]='Le port doit être un nombre.'
  M[ask_timezone]='Fuseau horaire'
  M[step_webserver]='Serveur web (proxy inverse)'
  M[webserver_info]='Un serveur web devant Guiderr lui donne un nom de domaine et HTTPS. Sans lui, Guiderr est accessible directement sur le port %s, ce qui suffit à la maison.'
  M[webserver_found]='Trouvé sur ce serveur : %s'
  M[webserver_question]='Serveur web'
  M[webserver_none]='Aucun : ouvrir Guiderr directement sur %s'
  M[webserver_caddy]='Caddy (HTTPS configuré automatiquement)'
  M[domain_needed]='--domain est nécessaire avec --webserver %s.'
  M[ask_domain]='Nom de domaine pour Guiderr (par ex. %s)'
  M[bad_domain]='Cela ne ressemble pas à un nom de domaine : %s'
  M[https_info]='HTTPS exige que le domaine pointe vers ce serveur et que les ports 80 et 443 soient ouverts depuis Internet.'
  M[https_question]='Configurer HTTPS avec un certificat gratuit de Let’s Encrypt ?'
  M[ask_email]='E-mail pour Let’s Encrypt (avis d’expiration)'
  M[no_email]='Aucun e-mail indiqué ; HTTPS est ignoré. Lancez certbot plus tard.'
  M[other_webserver]='%s tourne aussi. Un seul serveur web peut utiliser les ports 80 et 443.'
  M[step_summary]='Récapitulatif'
  M[sum_distro]='Distribution :'
  M[sum_method]='Méthode :'
  M[sum_folder]='Dossier :'
  M[sum_port]='Port :'
  M[sum_timezone]='Fuseau :'
  M[sum_language]='Langue :'
  M[sum_webserver]='Serveur web :'
  M[sum_none]='aucun'
  M[sum_webserver_for]='%s pour %s (HTTPS : %s)'
  M[install_now]='Installer maintenant ?'
  M[cancelled]='Annulé.'
  M[docker_present]='Docker et Docker Compose sont installés'
  M[step_install_docker]='Installation de Docker'
  M[no_codename]='Nom de version introuvable pour le dépôt Docker. Installez Docker vous-même et relancez l’installation.'
  M[no_compose]='Docker Compose ne s’est pas installé. Installez-le et relancez l’installation.'
  M[docker_installed]='Docker est installé'
  M[step_guiderr_docker]='Installation de Guiderr (Docker)'
  M[keep_compose]='Votre docker-compose.yml est conservé'
  M[step_start]='Démarrage de la dernière version de Guiderr'
  M[runs_container]='Guiderr tourne dans le conteneur Guiderr (%s)'
  M[node_present]='Node.js %s est installé'
  M[node_present_in]='Node.js %s est installé dans %s'
  M[step_node]='Installation de Node.js %s dans %s'
  M[node_no_build]='Pas de version de Node.js pour %s.'
  M[node_not_found]='Node.js introuvable pour %s.'
  M[node_checksum]='Le téléchargement de Node.js ne correspond pas à sa somme de contrôle.'
  M[step_tools]='Installation des outils'
  M[step_guiderr_node]='Installation de Guiderr (Node.js)'
  M[dir_not_empty]='%s n’est pas vide. Choisissez un autre dossier avec --dir.'
  M[runs_service]='Guiderr tourne comme service guiderr'
  M[step_build]='Compilation de la dernière version de Guiderr'
  M[step_setup]='Configuration de %s'
  M[step_certbot]='Installation de Certbot'
  M[certbot_failed]='Certbot n’a pas pu être installé. Configurez HTTPS vous-même plus tard.'
  M[cert_ok]='Certificat HTTPS pour %s'
  M[cert_failed]='Le certificat a échoué. Vérifiez que %s pointe vers ce serveur et que les ports 80 et 443 sont ouverts,'
  M[cert_retry]='puis lancez : %s'
  M[caddy_https]='Caddy obtient lui-même le certificat HTTPS pour %s'
  M[firewall_opened]='Port(s) %s ouvert(s) dans %s'
  M[firewall_none]='Aucun pare-feu actif trouvé (firewalld ou ufw).'
  M[health_ok]='Guiderr répond sur le port %s'
  M[health_failed]='Guiderr n’a pas répondu en deux minutes. Consultez le journal (voir ci-dessous).'
  M[docker_missing]='Docker est absent.'
  M[updated]='Guiderr est à jour.'
  M[updated_text]='L’administrateur verra les nouveautés à sa première connexion.'
  M[step_firewall]='Pare-feu'
  M[installed]='Guiderr est installé.'
  M[open_url]='Ouvrez %s, connectez-vous et choisissez Plex, Jellyfin ou Emby.'
  M[first_admin]='Le premier compte qui se connecte devient administrateur.'
  M[files]='Fichiers :'
  M[log]='Journal :'
  M[update]='Mise à jour :'
  M[update_how]='relancez l’installation, ou : %s'
  M[https_not_set]='HTTPS n’est pas encore configuré ; voir les messages ci-dessus.'
  M[usage]='Installation de Guiderr

Utilisation : install.sh [options]
              curl -fsSL %s/install.sh | sudo bash -s -- [options]

Sans options, l’installation demande tout ce dont elle a besoin et propose des valeurs par défaut sensées.

Options :
  --lang CODE              Langue de l’installation et de Guiderr : en (UK), en-US, da, de, es, fr,
                           it, nl, no, pl, pt, fi ou sv (par défaut : demandée, suggérée par le système)
  --method docker|node     Faire tourner Guiderr dans Docker (par défaut) ou comme service Node.js
  --distro NAME            Ignorer la détection : debian, fedora, rhel, arch, suse ou alpine
  --webserver NAME         Proxy inverse devant Guiderr : none, nginx, apache ou caddy
  --domain NAME            Nom de domaine du serveur web, par ex. media.example.com
  --email ADDRESS          E-mail pour Let’s Encrypt (Nginx et Apache)
  --no-https               Ne pas configurer HTTPS
  --port PORT              Port d’écoute de Guiderr (par défaut 3000)
  --dir PATH               Dossier d’installation (par défaut /opt/guiderr)
  --timezone ZONE          Fuseau horaire, par ex. Europe/Paris (par défaut : celui du serveur)
  --update                 Seulement mettre à jour une installation existante vers la dernière version
  -y, --yes                Ne rien demander ; utiliser les options données et les valeurs par défaut
  --dry-run                Afficher ce qui serait fait, sans rien modifier
  -h, --help               Afficher cette aide'
}

msgs_es() {
  M[error]='Error:'
  M[title]='Instalador de Guiderr'
  M[yes_default]='[S/n]'
  M[no_default]='[s/N]'
  M[yes_letters]='Ss'
  M[default_mark]='(predeterminado)'
  M[choose_prompt]='Elige 1-%s'
  M[opt_lang]='Idioma desconocido para --lang: %s. Usa uno de: %s'
  M[opt_unknown]='Opción desconocida: %s'
  M[opt_method]='--method debe ser docker o node'
  M[opt_distro]='--distro debe ser debian, fedora, rhel, arch, suse o alpine'
  M[opt_webserver]='--webserver debe ser none, nginx, apache o caddy'
  M[opt_port]='--port debe ser un número del 1 al 65535'
  M[not_linux]='Este instalador es para Linux. Para otros sistemas, consulta %s'
  M[need_root]='Ejecuta el instalador como root, por ejemplo: %s'
  M[no_curl]='Falta curl. Instálalo primero (por ejemplo apt install curl, dnf install curl o apk add curl).'
  M[service_fail]='No se pudo activar el servicio %s; inícialo tú.'
  M[step_language]='Idioma'
  M[language_question]='¿Qué idioma deben usar el instalador y Guiderr?'
  M[language_ok]='Idioma: %s'
  M[language_saved]='Idioma (%s) guardado en %s'
  M[language_admin_note]='Guiderr mantiene el idioma del sistema ya elegido en Admin → Ajustes. Cámbialo ahí si quieres otro.'
  M[dry_run]='Simulación: no se cambia nada.'
  M[step_distro]='Distribución de Linux'
  M[detected]='Detectada: %s'
  M[is_right]='¿Es correcto?'
  M[no_distro_yes]='No se pudo detectar la distribución. Usa --distro.'
  M[no_distro]='No se pudo detectar la distribución (%s).'
  M[which_linux]='¿Qué tipo de Linux es este?'
  M[distro_debian]='Debian, Ubuntu, Linux Mint, Raspberry Pi OS u otro sistema basado en Debian'
  M[distro_list]='%s o %s'
  M[using_family]='Usando la familia %s'
  M[step_existing]='Instalación existente'
  M[already_installed]='Guiderr ya está instalado en %s (%s).'
  M[only_update]='¿Solo actualizar a la versión más reciente?'
  M[no_installation]='No se encontró ninguna instalación en %s. Usa --dir, o quita --update para instalar.'
  M[step_method]='Cómo se ejecuta Guiderr'
  M[docker_x86_only]='La imagen de Docker solo está hecha para x86_64 y ARM de 64 bits, y esta máquina es %s.'
  M[install_with]='Instalar Guiderr con'
  M[method_docker]='Docker (recomendado): la imagen lista para usar, fácil de actualizar'
  M[method_node]='Node.js: desde el código fuente, como servicio del sistema'
  M[docker_arch]='La imagen de Docker solo existe para x86_64 y ARM de 64 bits (esta es %s). Usa --method node.'
  M[arm32]='Guiderr necesita un sistema de 64 bits, y este es de 32 bits (%s). Una Raspberry Pi 3, 4, 5 o Zero 2 W puede usar la versión de 64 bits de Raspberry Pi OS: instálala y vuelve a ejecutar el script.'
  M[alpine_docker]='En Alpine, usa Docker (--method docker).'
  M[node_systemd]='La instalación con Node.js necesita systemd. Usa Docker en su lugar.'
  M[method_ok]='Método: %s'
  M[ask_port]='Puerto para Guiderr'
  M[port_number]='El puerto debe ser un número.'
  M[ask_timezone]='Zona horaria'
  M[step_webserver]='Servidor web (proxy inverso)'
  M[webserver_info]='Un servidor web delante de Guiderr le da un nombre de dominio y HTTPS. Sin él, a Guiderr se accede directamente por el puerto %s, lo que basta en casa.'
  M[webserver_found]='Encontrado en este servidor: %s'
  M[webserver_question]='Servidor web'
  M[webserver_none]='Ninguno: abrir Guiderr directamente en %s'
  M[webserver_caddy]='Caddy (HTTPS configurado automáticamente)'
  M[domain_needed]='--domain es necesario con --webserver %s.'
  M[ask_domain]='Nombre de dominio para Guiderr (por ejemplo %s)'
  M[bad_domain]='Eso no parece un nombre de dominio: %s'
  M[https_info]='HTTPS requiere que el dominio apunte a este servidor y que los puertos 80 y 443 estén abiertos desde internet.'
  M[https_question]='¿Configurar HTTPS con un certificado gratuito de Let’s Encrypt?'
  M[ask_email]='Correo para Let’s Encrypt (avisos de caducidad)'
  M[no_email]='No se indicó correo; se omite HTTPS. Ejecuta certbot más tarde.'
  M[other_webserver]='%s también está en marcha. Solo un servidor web puede usar los puertos 80 y 443.'
  M[step_summary]='Resumen'
  M[sum_distro]='Distribución:'
  M[sum_method]='Método:'
  M[sum_folder]='Carpeta:'
  M[sum_port]='Puerto:'
  M[sum_timezone]='Zona horaria:'
  M[sum_language]='Idioma:'
  M[sum_webserver]='Servidor web:'
  M[sum_none]='ninguno'
  M[sum_webserver_for]='%s para %s (HTTPS: %s)'
  M[install_now]='¿Instalar ahora?'
  M[cancelled]='Cancelado.'
  M[docker_present]='Docker y Docker Compose están instalados'
  M[step_install_docker]='Instalando Docker'
  M[no_codename]='No se encontró el nombre de versión para el repositorio de Docker. Instala Docker tú y vuelve a ejecutar el instalador.'
  M[no_compose]='Docker Compose no se instaló. Instálalo y vuelve a ejecutar el instalador.'
  M[docker_installed]='Docker está instalado'
  M[step_guiderr_docker]='Instalando Guiderr (Docker)'
  M[keep_compose]='Se conserva tu docker-compose.yml'
  M[step_start]='Iniciando la versión más reciente de Guiderr'
  M[runs_container]='Guiderr se ejecuta como el contenedor Guiderr (%s)'
  M[node_present]='Node.js %s está instalado'
  M[node_present_in]='Node.js %s está instalado en %s'
  M[step_node]='Instalando Node.js %s en %s'
  M[node_no_build]='No hay versión de Node.js para %s.'
  M[node_not_found]='No se encontró Node.js para %s.'
  M[node_checksum]='La descarga de Node.js no coincide con su suma de comprobación.'
  M[step_tools]='Instalando herramientas'
  M[step_guiderr_node]='Instalando Guiderr (Node.js)'
  M[dir_not_empty]='%s no está vacía. Elige otra carpeta con --dir.'
  M[runs_service]='Guiderr se ejecuta como el servicio guiderr'
  M[step_build]='Compilando la versión más reciente de Guiderr'
  M[step_setup]='Configurando %s'
  M[step_certbot]='Instalando Certbot'
  M[certbot_failed]='No se pudo instalar Certbot. Configura HTTPS tú más tarde.'
  M[cert_ok]='Certificado HTTPS para %s'
  M[cert_failed]='El certificado falló. Comprueba que %s apunta a este servidor y que los puertos 80 y 443 están abiertos,'
  M[cert_retry]='y luego ejecuta: %s'
  M[caddy_https]='Caddy obtiene por sí mismo el certificado HTTPS para %s'
  M[firewall_opened]='Puerto(s) %s abierto(s) en %s'
  M[firewall_none]='No se encontró ningún cortafuegos activo (firewalld o ufw).'
  M[health_ok]='Guiderr responde en el puerto %s'
  M[health_failed]='Guiderr no respondió en dos minutos. Revisa el registro (ver abajo).'
  M[docker_missing]='Falta Docker.'
  M[updated]='Guiderr está actualizado.'
  M[updated_text]='El administrador verá las novedades la primera vez que inicie sesión.'
  M[step_firewall]='Cortafuegos'
  M[installed]='Guiderr está instalado.'
  M[open_url]='Abre %s, inicia sesión y elige Plex, Jellyfin o Emby.'
  M[first_admin]='La primera cuenta que inicie sesión se convierte en administrador.'
  M[files]='Archivos:'
  M[log]='Registro:'
  M[update]='Actualizar:'
  M[update_how]='vuelve a ejecutar el instalador, o: %s'
  M[https_not_set]='HTTPS aún no está configurado; mira los mensajes de arriba.'
  M[usage]='Instalador de Guiderr

Uso: install.sh [opciones]
     curl -fsSL %s/install.sh | sudo bash -s -- [opciones]

Sin opciones, el instalador pregunta todo lo que necesita y propone valores predeterminados razonables.

Opciones:
  --lang CODE              Idioma del instalador y de Guiderr: en (UK), en-US, da, de, es, fr,
                           it, nl, no, pl, pt, fi o sv (predeterminado: se pregunta, sugerido por el sistema)
  --method docker|node     Ejecutar Guiderr en Docker (predeterminado) o como servicio Node.js
  --distro NAME            Omitir la detección: debian, fedora, rhel, arch, suse o alpine
  --webserver NAME         Proxy inverso delante de Guiderr: none, nginx, apache o caddy
  --domain NAME            Nombre de dominio para el servidor web, por ejemplo media.example.com
  --email ADDRESS          Correo para Let’s Encrypt (Nginx y Apache)
  --no-https               No configurar HTTPS
  --port PORT              Puerto en el que escucha Guiderr (predeterminado 3000)
  --dir PATH               Carpeta de instalación (predeterminada /opt/guiderr)
  --timezone ZONE          Zona horaria, por ejemplo Europe/Madrid (predeterminada: la del servidor)
  --update                 Solo actualizar una instalación existente a la versión más reciente
  -y, --yes                No preguntar; usar las opciones dadas y valores predeterminados para el resto
  --dry-run                Mostrar lo que se haría, sin cambiar nada
  -h, --help               Mostrar esta ayuda'
}

msgs_it() {
  M[error]='Errore:'
  M[title]='Installazione di Guiderr'
  M[yes_default]='[S/n]'
  M[no_default]='[s/N]'
  M[yes_letters]='Ss'
  M[default_mark]='(predefinito)'
  M[choose_prompt]='Scegli 1-%s'
  M[opt_lang]='Lingua sconosciuta per --lang: %s. Usa una tra: %s'
  M[opt_unknown]='Opzione sconosciuta: %s'
  M[opt_method]='--method deve essere docker o node'
  M[opt_distro]='--distro deve essere debian, fedora, rhel, arch, suse o alpine'
  M[opt_webserver]='--webserver deve essere none, nginx, apache o caddy'
  M[opt_port]='--port deve essere un numero da 1 a 65535'
  M[not_linux]='Questo programma di installazione è per Linux. Per altri sistemi vedi %s'
  M[need_root]='Esegui l’installazione come root, ad es.: %s'
  M[no_curl]='curl manca. Installalo prima (ad es. apt install curl, dnf install curl o apk add curl).'
  M[service_fail]='Impossibile attivare il servizio %s; avvialo tu.'
  M[step_language]='Lingua'
  M[language_question]='Quale lingua devono usare l’installazione e Guiderr?'
  M[language_ok]='Lingua: %s'
  M[language_saved]='Lingua (%s) salvata in %s'
  M[language_admin_note]='Guiderr mantiene la lingua di sistema già scelta in Admin → Impostazioni. Cambiala lì se ne vuoi un’altra.'
  M[dry_run]='Prova a vuoto: non viene modificato nulla.'
  M[step_distro]='Distribuzione Linux'
  M[detected]='Rilevata: %s'
  M[is_right]='È corretto?'
  M[no_distro_yes]='Impossibile rilevare la distribuzione. Usa --distro.'
  M[no_distro]='Impossibile rilevare la distribuzione (%s).'
  M[which_linux]='Che tipo di Linux è questo?'
  M[distro_debian]='Debian, Ubuntu, Linux Mint, Raspberry Pi OS o un altro sistema basato su Debian'
  M[distro_list]='%s o %s'
  M[using_family]='Uso la famiglia %s'
  M[step_existing]='Installazione esistente'
  M[already_installed]='Guiderr è già installato in %s (%s).'
  M[only_update]='Aggiornare solo all’ultima versione?'
  M[no_installation]='Nessuna installazione trovata in %s. Usa --dir, oppure togli --update per installare.'
  M[step_method]='Come funziona Guiderr'
  M[docker_x86_only]='L’immagine Docker è fatta solo per x86_64 e ARM a 64 bit, e questa macchina è %s.'
  M[install_with]='Installa Guiderr con'
  M[method_docker]='Docker (consigliato): l’immagine pronta, facile da aggiornare'
  M[method_node]='Node.js: dal codice sorgente, come servizio di sistema'
  M[docker_arch]='L’immagine Docker esiste solo per x86_64 e ARM a 64 bit (questa è %s). Usa --method node.'
  M[arm32]='Guiderr richiede un sistema a 64 bit, e questo è a 32 bit (%s). Un Raspberry Pi 3, 4, 5 o Zero 2 W può usare la versione a 64 bit di Raspberry Pi OS: installala e riesegui lo script.'
  M[alpine_docker]='Su Alpine usa Docker (--method docker).'
  M[node_systemd]='L’installazione con Node.js richiede systemd. Usa Docker.'
  M[method_ok]='Metodo: %s'
  M[ask_port]='Porta per Guiderr'
  M[port_number]='La porta deve essere un numero.'
  M[ask_timezone]='Fuso orario'
  M[step_webserver]='Server web (reverse proxy)'
  M[webserver_info]='Un server web davanti a Guiderr gli dà un nome di dominio e HTTPS. Senza, Guiderr si raggiunge direttamente sulla porta %s, il che va bene a casa.'
  M[webserver_found]='Trovato su questo server: %s'
  M[webserver_question]='Server web'
  M[webserver_none]='Nessuno: apri Guiderr direttamente su %s'
  M[webserver_caddy]='Caddy (HTTPS configurato automaticamente)'
  M[domain_needed]='--domain è necessario con --webserver %s.'
  M[ask_domain]='Nome di dominio per Guiderr (ad es. %s)'
  M[bad_domain]='Non sembra un nome di dominio: %s'
  M[https_info]='HTTPS richiede che il dominio punti a questo server e che le porte 80 e 443 siano aperte da internet.'
  M[https_question]='Configurare HTTPS con un certificato gratuito di Let’s Encrypt?'
  M[ask_email]='E-mail per Let’s Encrypt (avvisi di scadenza)'
  M[no_email]='Nessuna e-mail indicata; HTTPS viene saltato. Esegui certbot più tardi.'
  M[other_webserver]='Anche %s è in esecuzione. Solo un server web può usare le porte 80 e 443.'
  M[step_summary]='Riepilogo'
  M[sum_distro]='Distribuzione:'
  M[sum_method]='Metodo:'
  M[sum_folder]='Cartella:'
  M[sum_port]='Porta:'
  M[sum_timezone]='Fuso orario:'
  M[sum_language]='Lingua:'
  M[sum_webserver]='Server web:'
  M[sum_none]='nessuno'
  M[sum_webserver_for]='%s per %s (HTTPS: %s)'
  M[install_now]='Installare ora?'
  M[cancelled]='Annullato.'
  M[docker_present]='Docker e Docker Compose sono installati'
  M[step_install_docker]='Installazione di Docker'
  M[no_codename]='Nome della versione per il repository Docker non trovato. Installa Docker tu ed esegui di nuovo l’installazione.'
  M[no_compose]='Docker Compose non si è installato. Installalo ed esegui di nuovo l’installazione.'
  M[docker_installed]='Docker è installato'
  M[step_guiderr_docker]='Installazione di Guiderr (Docker)'
  M[keep_compose]='Il tuo docker-compose.yml viene mantenuto'
  M[step_start]='Avvio dell’ultima versione di Guiderr'
  M[runs_container]='Guiderr gira come container Guiderr (%s)'
  M[node_present]='Node.js %s è installato'
  M[node_present_in]='Node.js %s è installato in %s'
  M[step_node]='Installazione di Node.js %s in %s'
  M[node_no_build]='Nessuna versione di Node.js per %s.'
  M[node_not_found]='Node.js non trovato per %s.'
  M[node_checksum]='Il download di Node.js non corrisponde al suo checksum.'
  M[step_tools]='Installazione degli strumenti'
  M[step_guiderr_node]='Installazione di Guiderr (Node.js)'
  M[dir_not_empty]='%s non è vuota. Scegli un’altra cartella con --dir.'
  M[runs_service]='Guiderr gira come servizio guiderr'
  M[step_build]='Compilazione dell’ultima versione di Guiderr'
  M[step_setup]='Configurazione di %s'
  M[step_certbot]='Installazione di Certbot'
  M[certbot_failed]='Impossibile installare Certbot. Configura HTTPS tu più tardi.'
  M[cert_ok]='Certificato HTTPS per %s'
  M[cert_failed]='Il certificato non è riuscito. Controlla che %s punti a questo server e che le porte 80 e 443 siano aperte,'
  M[cert_retry]='poi esegui: %s'
  M[caddy_https]='Caddy ottiene da solo il certificato HTTPS per %s'
  M[firewall_opened]='Porta/e %s aperta/e in %s'
  M[firewall_none]='Nessun firewall attivo trovato (firewalld o ufw).'
  M[health_ok]='Guiderr risponde sulla porta %s'
  M[health_failed]='Guiderr non ha risposto entro due minuti. Controlla il log (vedi sotto).'
  M[docker_missing]='Docker manca.'
  M[updated]='Guiderr è aggiornato.'
  M[updated_text]='L’amministratore vedrà le novità al primo accesso.'
  M[step_firewall]='Firewall'
  M[installed]='Guiderr è installato.'
  M[open_url]='Apri %s, accedi e scegli Plex, Jellyfin o Emby.'
  M[first_admin]='Il primo account che accede diventa amministratore.'
  M[files]='File:'
  M[log]='Log:'
  M[update]='Aggiorna:'
  M[update_how]='esegui di nuovo l’installazione, oppure: %s'
  M[https_not_set]='HTTPS non è ancora configurato; vedi i messaggi sopra.'
  M[usage]='Installazione di Guiderr

Uso: install.sh [opzioni]
     curl -fsSL %s/install.sh | sudo bash -s -- [opzioni]

Senza opzioni l’installazione chiede tutto ciò che le serve e propone valori predefiniti sensati.

Opzioni:
  --lang CODE              Lingua dell’installazione e di Guiderr: en (UK), en-US, da, de, es, fr,
                           it, nl, no, pl, pt, fi o sv (predefinita: viene chiesta, suggerita dal sistema)
  --method docker|node     Esegui Guiderr in Docker (predefinito) o come servizio Node.js
  --distro NAME            Salta il rilevamento: debian, fedora, rhel, arch, suse o alpine
  --webserver NAME         Reverse proxy davanti a Guiderr: none, nginx, apache o caddy
  --domain NAME            Nome di dominio per il server web, ad es. media.example.com
  --email ADDRESS          E-mail per Let’s Encrypt (Nginx e Apache)
  --no-https               Non configurare HTTPS
  --port PORT              Porta su cui Guiderr ascolta (predefinita 3000)
  --dir PATH               Cartella di installazione (predefinita /opt/guiderr)
  --timezone ZONE          Fuso orario, ad es. Europe/Rome (predefinito: quello del server)
  --update                 Aggiorna solo un’installazione esistente all’ultima versione
  -y, --yes                Non chiedere; usa le opzioni date e i valori predefiniti per il resto
  --dry-run                Mostra cosa verrebbe fatto, senza cambiare nulla
  -h, --help               Mostra questo aiuto'
}

msgs_pt() {
  M[error]='Erro:'
  M[title]='Instalador do Guiderr'
  M[yes_default]='[S/n]'
  M[no_default]='[s/N]'
  M[yes_letters]='Ss'
  M[default_mark]='(padrão)'
  M[choose_prompt]='Escolha 1-%s'
  M[opt_lang]='Idioma desconhecido para --lang: %s. Use um destes: %s'
  M[opt_unknown]='Opção desconhecida: %s'
  M[opt_method]='--method precisa ser docker ou node'
  M[opt_distro]='--distro precisa ser debian, fedora, rhel, arch, suse ou alpine'
  M[opt_webserver]='--webserver precisa ser none, nginx, apache ou caddy'
  M[opt_port]='--port precisa ser um número de 1 a 65535'
  M[not_linux]='Este instalador é para Linux. Para outros sistemas, veja %s'
  M[need_root]='Execute o instalador como root, por exemplo: %s'
  M[no_curl]='Falta o curl. Instale-o primeiro (por exemplo apt install curl, dnf install curl ou apk add curl).'
  M[service_fail]='Não foi possível ativar o serviço %s; inicie-o você mesmo.'
  M[step_language]='Idioma'
  M[language_question]='Qual idioma o instalador e o Guiderr devem usar?'
  M[language_ok]='Idioma: %s'
  M[language_saved]='Idioma (%s) salvo em %s'
  M[language_admin_note]='O Guiderr mantém o idioma do sistema já escolhido em Admin → Configurações. Mude-o lá se quiser outro.'
  M[dry_run]='Simulação: nada é alterado.'
  M[step_distro]='Distribuição Linux'
  M[detected]='Detectada: %s'
  M[is_right]='Está certo?'
  M[no_distro_yes]='Não foi possível detectar a distribuição. Use --distro.'
  M[no_distro]='Não foi possível detectar a distribuição (%s).'
  M[which_linux]='Que tipo de Linux é este?'
  M[distro_debian]='Debian, Ubuntu, Linux Mint, Raspberry Pi OS ou outro sistema baseado no Debian'
  M[distro_list]='%s ou %s'
  M[using_family]='Usando a família %s'
  M[step_existing]='Instalação existente'
  M[already_installed]='O Guiderr já está instalado em %s (%s).'
  M[only_update]='Apenas atualizar para a versão mais recente?'
  M[no_installation]='Nenhuma instalação encontrada em %s. Use --dir, ou tire o --update para instalar.'
  M[step_method]='Como o Guiderr roda'
  M[docker_x86_only]='A imagem Docker só é feita para x86_64 e ARM de 64 bits, e esta máquina é %s.'
  M[install_with]='Instalar o Guiderr com'
  M[method_docker]='Docker (recomendado): a imagem pronta, fácil de atualizar'
  M[method_node]='Node.js: a partir do código-fonte, como serviço do sistema'
  M[docker_arch]='A imagem Docker só existe para x86_64 e ARM de 64 bits (esta é %s). Use --method node.'
  M[arm32]='O Guiderr precisa de um sistema de 64 bits, e este é de 32 bits (%s). Um Raspberry Pi 3, 4, 5 ou Zero 2 W pode usar a versão de 64 bits do Raspberry Pi OS: instale-a e rode o script de novo.'
  M[alpine_docker]='No Alpine, use Docker (--method docker).'
  M[node_systemd]='A instalação com Node.js precisa do systemd. Use Docker.'
  M[method_ok]='Método: %s'
  M[ask_port]='Porta do Guiderr'
  M[port_number]='A porta precisa ser um número.'
  M[ask_timezone]='Fuso horário'
  M[step_webserver]='Servidor web (proxy reverso)'
  M[webserver_info]='Um servidor web na frente do Guiderr dá a ele um nome de domínio e HTTPS. Sem ele, o Guiderr é acessado direto pela porta %s, o que basta em casa.'
  M[webserver_found]='Encontrado neste servidor: %s'
  M[webserver_question]='Servidor web'
  M[webserver_none]='Nenhum: abrir o Guiderr direto em %s'
  M[webserver_caddy]='Caddy (HTTPS configurado automaticamente)'
  M[domain_needed]='--domain é necessário com --webserver %s.'
  M[ask_domain]='Nome de domínio para o Guiderr (por exemplo %s)'
  M[bad_domain]='Isso não parece um nome de domínio: %s'
  M[https_info]='O HTTPS exige que o domínio aponte para este servidor e que as portas 80 e 443 estejam abertas para a internet.'
  M[https_question]='Configurar HTTPS com um certificado gratuito do Let’s Encrypt?'
  M[ask_email]='E-mail para o Let’s Encrypt (avisos de expiração)'
  M[no_email]='Nenhum e-mail informado; o HTTPS foi pulado. Rode o certbot depois.'
  M[other_webserver]='%s também está rodando. Só um servidor web pode usar as portas 80 e 443.'
  M[step_summary]='Resumo'
  M[sum_distro]='Distribuição:'
  M[sum_method]='Método:'
  M[sum_folder]='Pasta:'
  M[sum_port]='Porta:'
  M[sum_timezone]='Fuso horário:'
  M[sum_language]='Idioma:'
  M[sum_webserver]='Servidor web:'
  M[sum_none]='nenhum'
  M[sum_webserver_for]='%s para %s (HTTPS: %s)'
  M[install_now]='Instalar agora?'
  M[cancelled]='Cancelado.'
  M[docker_present]='Docker e Docker Compose estão instalados'
  M[step_install_docker]='Instalando o Docker'
  M[no_codename]='Não foi encontrado o nome da versão para o repositório do Docker. Instale o Docker você mesmo e rode o instalador de novo.'
  M[no_compose]='O Docker Compose não foi instalado. Instale-o e rode o instalador de novo.'
  M[docker_installed]='O Docker está instalado'
  M[step_guiderr_docker]='Instalando o Guiderr (Docker)'
  M[keep_compose]='Seu docker-compose.yml foi mantido'
  M[step_start]='Iniciando a versão mais recente do Guiderr'
  M[runs_container]='O Guiderr roda como o contêiner Guiderr (%s)'
  M[node_present]='O Node.js %s está instalado'
  M[node_present_in]='O Node.js %s está instalado em %s'
  M[step_node]='Instalando o Node.js %s em %s'
  M[node_no_build]='Não há versão do Node.js para %s.'
  M[node_not_found]='Não foi encontrado o Node.js para %s.'
  M[node_checksum]='O download do Node.js não confere com a soma de verificação.'
  M[step_tools]='Instalando ferramentas'
  M[step_guiderr_node]='Instalando o Guiderr (Node.js)'
  M[dir_not_empty]='%s não está vazia. Escolha outra pasta com --dir.'
  M[runs_service]='O Guiderr roda como o serviço guiderr'
  M[step_build]='Compilando a versão mais recente do Guiderr'
  M[step_setup]='Configurando o %s'
  M[step_certbot]='Instalando o Certbot'
  M[certbot_failed]='Não foi possível instalar o Certbot. Configure o HTTPS você mesmo depois.'
  M[cert_ok]='Certificado HTTPS para %s'
  M[cert_failed]='O certificado falhou. Verifique se %s aponta para este servidor e se as portas 80 e 443 estão abertas,'
  M[cert_retry]='e depois rode: %s'
  M[caddy_https]='O Caddy obtém sozinho o certificado HTTPS para %s'
  M[firewall_opened]='Porta(s) %s aberta(s) no %s'
  M[firewall_none]='Nenhum firewall ativo encontrado (firewalld ou ufw).'
  M[health_ok]='O Guiderr responde na porta %s'
  M[health_failed]='O Guiderr não respondeu em dois minutos. Veja o log (abaixo).'
  M[docker_missing]='Falta o Docker.'
  M[updated]='O Guiderr está atualizado.'
  M[updated_text]='O administrador vê as novidades na primeira vez que entrar.'
  M[step_firewall]='Firewall'
  M[installed]='O Guiderr está instalado.'
  M[open_url]='Abra %s, entre e escolha Plex, Jellyfin ou Emby.'
  M[first_admin]='A primeira conta a entrar se torna administrador.'
  M[files]='Arquivos:'
  M[log]='Log:'
  M[update]='Atualizar:'
  M[update_how]='rode o instalador de novo, ou: %s'
  M[https_not_set]='O HTTPS ainda não está configurado; veja as mensagens acima.'
  M[usage]='Instalador do Guiderr

Uso: install.sh [opções]
     curl -fsSL %s/install.sh | sudo bash -s -- [opções]

Sem opções, o instalador pergunta tudo o que precisa e sugere valores padrão sensatos.

Opções:
  --lang CODE              Idioma do instalador e do Guiderr: en (UK), en-US, da, de, es, fr,
                           it, nl, no, pl, pt, fi ou sv (padrão: perguntado, sugerido pelo sistema)
  --method docker|node     Rodar o Guiderr no Docker (padrão) ou como serviço Node.js
  --distro NAME            Pular a detecção: debian, fedora, rhel, arch, suse ou alpine
  --webserver NAME         Proxy reverso na frente do Guiderr: none, nginx, apache ou caddy
  --domain NAME            Nome de domínio para o servidor web, por exemplo media.example.com
  --email ADDRESS          E-mail para o Let’s Encrypt (Nginx e Apache)
  --no-https               Não configurar HTTPS
  --port PORT              Porta em que o Guiderr escuta (padrão 3000)
  --dir PATH               Pasta de instalação (padrão /opt/guiderr)
  --timezone ZONE          Fuso horário, por exemplo America/Sao_Paulo (padrão: o do servidor)
  --update                 Apenas atualizar uma instalação existente para a versão mais recente
  -y, --yes                Não perguntar; usar as opções dadas e valores padrão para o resto
  --dry-run                Mostrar o que seria feito, sem alterar nada
  -h, --help               Mostrar esta ajuda'
}

msgs_nl() {
  M[error]='Fout:'
  M[title]='Guiderr-installatie'
  M[yes_default]='[J/n]'
  M[no_default]='[j/N]'
  M[yes_letters]='Jj'
  M[default_mark]='(standaard)'
  M[choose_prompt]='Kies 1-%s'
  M[opt_lang]='Onbekende taal voor --lang: %s. Gebruik een van: %s'
  M[opt_unknown]='Onbekende optie: %s'
  M[opt_method]='--method moet docker of node zijn'
  M[opt_distro]='--distro moet debian, fedora, rhel, arch, suse of alpine zijn'
  M[opt_webserver]='--webserver moet none, nginx, apache of caddy zijn'
  M[opt_port]='--port moet een getal van 1 tot 65535 zijn'
  M[not_linux]='Dit installatiescript is voor Linux. Zie %s voor andere systemen.'
  M[need_root]='Voer de installatie uit als root, bijv.: %s'
  M[no_curl]='curl ontbreekt. Installeer het eerst (bijv. apt install curl, dnf install curl of apk add curl).'
  M[service_fail]='Kon de dienst %s niet inschakelen; start hem zelf.'
  M[step_language]='Taal'
  M[language_question]='Welke taal moeten de installatie en Guiderr gebruiken?'
  M[language_ok]='Taal: %s'
  M[language_saved]='Taal (%s) opgeslagen in %s'
  M[language_admin_note]='Guiderr houdt de systeemtaal die al is gekozen onder Beheer → Instellingen. Wijzig die daar als je een andere wilt.'
  M[dry_run]='Proefdraaien: er wordt niets veranderd.'
  M[step_distro]='Linux-distributie'
  M[detected]='Gevonden: %s'
  M[is_right]='Klopt dat?'
  M[no_distro_yes]='Kon de distributie niet herkennen. Gebruik --distro.'
  M[no_distro]='Kon de distributie niet herkennen (%s).'
  M[which_linux]='Wat voor Linux is dit?'
  M[distro_debian]='Debian, Ubuntu, Linux Mint, Raspberry Pi OS of een ander op Debian gebaseerd systeem'
  M[distro_list]='%s of %s'
  M[using_family]='De %s-familie wordt gebruikt'
  M[step_existing]='Bestaande installatie'
  M[already_installed]='Guiderr is al geïnstalleerd in %s (%s).'
  M[only_update]='Alleen bijwerken naar de nieuwste versie?'
  M[no_installation]='Geen installatie gevonden in %s. Gebruik --dir, of laat --update weg om te installeren.'
  M[step_method]='Hoe Guiderr draait'
  M[docker_x86_only]='De Docker-image is alleen gebouwd voor x86_64 en 64-bits ARM, en deze machine is %s.'
  M[install_with]='Guiderr installeren met'
  M[method_docker]='Docker (aanbevolen): de kant-en-klare image, makkelijk bij te werken'
  M[method_node]='Node.js: vanuit de broncode, als systeemdienst'
  M[docker_arch]='De Docker-image bestaat alleen voor x86_64 en 64-bits ARM (dit is %s). Gebruik --method node.'
  M[arm32]='Guiderr heeft een 64-bits systeem nodig, en dit is 32-bits (%s). Een Raspberry Pi 3, 4, 5 of Zero 2 W kan de 64-bits versie van Raspberry Pi OS draaien: installeer die en voer het script opnieuw uit.'
  M[alpine_docker]='Gebruik op Alpine Docker (--method docker).'
  M[node_systemd]='De Node.js-installatie heeft systemd nodig. Gebruik in plaats daarvan Docker.'
  M[method_ok]='Methode: %s'
  M[ask_port]='Poort voor Guiderr'
  M[port_number]='De poort moet een getal zijn.'
  M[ask_timezone]='Tijdzone'
  M[step_webserver]='Webserver (reverse proxy)'
  M[webserver_info]='Een webserver vóór Guiderr geeft het een domeinnaam en HTTPS. Zonder webserver bereik je Guiderr rechtstreeks op poort %s, wat thuis prima is.'
  M[webserver_found]='Gevonden op deze server: %s'
  M[webserver_question]='Webserver'
  M[webserver_none]='Geen: open Guiderr rechtstreeks op %s'
  M[webserver_caddy]='Caddy (HTTPS automatisch ingesteld)'
  M[domain_needed]='--domain is nodig met --webserver %s.'
  M[ask_domain]='Domeinnaam voor Guiderr (bijv. %s)'
  M[bad_domain]='Dat lijkt geen domeinnaam: %s'
  M[https_info]='Voor HTTPS moet het domein naar deze server wijzen en moeten poort 80 en 443 open zijn vanaf internet.'
  M[https_question]='HTTPS instellen met een gratis certificaat van Let’s Encrypt?'
  M[ask_email]='E-mail voor Let’s Encrypt (meldingen over verlopen)'
  M[no_email]='Geen e-mail opgegeven; HTTPS wordt overgeslagen. Voer certbot later uit.'
  M[other_webserver]='%s draait ook. Maar één webserver kan poort 80 en 443 gebruiken.'
  M[step_summary]='Overzicht'
  M[sum_distro]='Distributie:'
  M[sum_method]='Methode:'
  M[sum_folder]='Map:'
  M[sum_port]='Poort:'
  M[sum_timezone]='Tijdzone:'
  M[sum_language]='Taal:'
  M[sum_webserver]='Webserver:'
  M[sum_none]='geen'
  M[sum_webserver_for]='%s voor %s (HTTPS: %s)'
  M[install_now]='Nu installeren?'
  M[cancelled]='Geannuleerd.'
  M[docker_present]='Docker en Docker Compose zijn geïnstalleerd'
  M[step_install_docker]='Docker installeren'
  M[no_codename]='Kon de versienaam voor de Docker-repository niet vinden. Installeer Docker zelf en voer de installatie opnieuw uit.'
  M[no_compose]='Docker Compose is niet geïnstalleerd. Installeer het en voer de installatie opnieuw uit.'
  M[docker_installed]='Docker is geïnstalleerd'
  M[step_guiderr_docker]='Guiderr installeren (Docker)'
  M[keep_compose]='Je docker-compose.yml blijft behouden'
  M[step_start]='De nieuwste Guiderr starten'
  M[runs_container]='Guiderr draait als de container Guiderr (%s)'
  M[node_present]='Node.js %s is geïnstalleerd'
  M[node_present_in]='Node.js %s is geïnstalleerd in %s'
  M[step_node]='Node.js %s installeren in %s'
  M[node_no_build]='Geen Node.js-versie voor %s.'
  M[node_not_found]='Kon Node.js voor %s niet vinden.'
  M[node_checksum]='De download van Node.js klopte niet met de controlesom.'
  M[step_tools]='Hulpmiddelen installeren'
  M[step_guiderr_node]='Guiderr installeren (Node.js)'
  M[dir_not_empty]='%s is niet leeg. Kies een andere map met --dir.'
  M[runs_service]='Guiderr draait als de dienst guiderr'
  M[step_build]='De nieuwste Guiderr bouwen'
  M[step_setup]='%s instellen'
  M[step_certbot]='Certbot installeren'
  M[certbot_failed]='Certbot kon niet worden geïnstalleerd. Stel HTTPS later zelf in.'
  M[cert_ok]='HTTPS-certificaat voor %s'
  M[cert_failed]='Het certificaat is mislukt. Controleer of %s naar deze server wijst en of poort 80 en 443 open zijn,'
  M[cert_retry]='en voer dan uit: %s'
  M[caddy_https]='Caddy haalt het HTTPS-certificaat voor %s zelf op'
  M[firewall_opened]='Poort(en) %s geopend in %s'
  M[firewall_none]='Geen actieve firewall gevonden (firewalld of ufw).'
  M[health_ok]='Guiderr antwoordt op poort %s'
  M[health_failed]='Guiderr antwoordde niet binnen twee minuten. Bekijk het logboek (zie hieronder).'
  M[docker_missing]='Docker ontbreekt.'
  M[updated]='Guiderr is bijgewerkt.'
  M[updated_text]='De beheerder ziet wat er nieuw is bij de eerste keer inloggen.'
  M[step_firewall]='Firewall'
  M[installed]='Guiderr is geïnstalleerd.'
  M[open_url]='Open %s, log in en kies Plex, Jellyfin of Emby.'
  M[first_admin]='Het eerste account dat inlogt, wordt beheerder.'
  M[files]='Bestanden:'
  M[log]='Logboek:'
  M[update]='Bijwerken:'
  M[update_how]='voer de installatie opnieuw uit, of: %s'
  M[https_not_set]='HTTPS is nog niet ingesteld; zie de meldingen hierboven.'
  M[usage]='Guiderr-installatie

Gebruik: install.sh [opties]
         curl -fsSL %s/install.sh | sudo bash -s -- [opties]

Zonder opties vraagt de installatie naar alles wat nodig is en stelt zinnige standaardwaarden voor.

Opties:
  --lang CODE              Taal voor de installatie en Guiderr: en (UK), en-US, da, de, es, fr,
                           it, nl, no, pl, pt, fi of sv (standaard: wordt gevraagd, voorstel van het systeem)
  --method docker|node     Guiderr in Docker draaien (standaard) of als Node.js-dienst
  --distro NAME            Herkenning overslaan: debian, fedora, rhel, arch, suse of alpine
  --webserver NAME         Reverse proxy vóór Guiderr: none, nginx, apache of caddy
  --domain NAME            Domeinnaam voor de webserver, bijv. media.example.com
  --email ADDRESS          E-mail voor Let’s Encrypt (Nginx en Apache)
  --no-https               Geen HTTPS instellen
  --port PORT              Poort waarop Guiderr luistert (standaard 3000)
  --dir PATH               Installatiemap (standaard /opt/guiderr)
  --timezone ZONE          Tijdzone, bijv. Europe/Amsterdam (standaard: die van de server)
  --update                 Alleen een bestaande installatie bijwerken naar de nieuwste versie
  -y, --yes                Niet vragen; gebruik de opgegeven opties en standaardwaarden voor de rest
  --dry-run                Laten zien wat er zou gebeuren, zonder iets te veranderen
  -h, --help               Deze hulp tonen'
}

msgs_pl() {
  M[error]='Błąd:'
  M[title]='Instalator Guiderr'
  M[yes_default]='[T/n]'
  M[no_default]='[t/N]'
  M[yes_letters]='Tt'
  M[default_mark]='(domyślnie)'
  M[choose_prompt]='Wybierz 1-%s'
  M[opt_lang]='Nieznany język dla --lang: %s. Użyj jednego z: %s'
  M[opt_unknown]='Nieznana opcja: %s'
  M[opt_method]='--method musi mieć wartość docker lub node'
  M[opt_distro]='--distro musi mieć wartość debian, fedora, rhel, arch, suse lub alpine'
  M[opt_webserver]='--webserver musi mieć wartość none, nginx, apache lub caddy'
  M[opt_port]='--port musi być liczbą od 1 do 65535'
  M[not_linux]='Ten instalator jest dla Linuksa. Inne systemy: zobacz %s'
  M[need_root]='Uruchom instalator jako root, np.: %s'
  M[no_curl]='Brak curl. Najpierw go zainstaluj (np. apt install curl, dnf install curl lub apk add curl).'
  M[service_fail]='Nie udało się włączyć usługi %s; uruchom ją samodzielnie.'
  M[step_language]='Język'
  M[language_question]='Jakiego języka mają używać instalator i Guiderr?'
  M[language_ok]='Język: %s'
  M[language_saved]='Zapisano język (%s) w %s'
  M[language_admin_note]='Guiderr zachowuje język systemu wybrany już w Admin → Ustawienia. Zmień go tam, jeśli chcesz inny.'
  M[dry_run]='Próba na sucho: nic nie zostanie zmienione.'
  M[step_distro]='Dystrybucja Linuksa'
  M[detected]='Wykryto: %s'
  M[is_right]='Czy to się zgadza?'
  M[no_distro_yes]='Nie udało się wykryć dystrybucji. Użyj --distro.'
  M[no_distro]='Nie udało się wykryć dystrybucji (%s).'
  M[which_linux]='Jaki to rodzaj Linuksa?'
  M[distro_debian]='Debian, Ubuntu, Linux Mint, Raspberry Pi OS lub inny system oparty na Debianie'
  M[distro_list]='%s lub %s'
  M[using_family]='Używana rodzina: %s'
  M[step_existing]='Istniejąca instalacja'
  M[already_installed]='Guiderr jest już zainstalowany w %s (%s).'
  M[only_update]='Tylko zaktualizować do najnowszej wersji?'
  M[no_installation]='Nie znaleziono instalacji w %s. Użyj --dir albo pomiń --update, aby zainstalować.'
  M[step_method]='Jak działa Guiderr'
  M[docker_x86_only]='Obraz Docker jest zbudowany tylko dla x86_64 i 64-bitowego ARM, a ta maszyna to %s.'
  M[install_with]='Zainstaluj Guiderr za pomocą'
  M[method_docker]='Docker (zalecane): gotowy obraz, łatwy do aktualizacji'
  M[method_node]='Node.js: z kodu źródłowego, jako usługa systemowa'
  M[docker_arch]='Obraz Docker istnieje tylko dla x86_64 i 64-bitowego ARM (to jest %s). Użyj --method node.'
  M[arm32]='Guiderr wymaga systemu 64-bitowego, a ten jest 32-bitowy (%s). Raspberry Pi 3, 4, 5 i Zero 2 W mogą działać z 64-bitową wersją Raspberry Pi OS: zainstaluj ją i uruchom skrypt ponownie.'
  M[alpine_docker]='Na Alpine użyj Dockera (--method docker).'
  M[node_systemd]='Instalacja z Node.js wymaga systemd. Użyj zamiast tego Dockera.'
  M[method_ok]='Metoda: %s'
  M[ask_port]='Port dla Guiderr'
  M[port_number]='Port musi być liczbą.'
  M[ask_timezone]='Strefa czasowa'
  M[step_webserver]='Serwer WWW (reverse proxy)'
  M[webserver_info]='Serwer WWW przed Guiderr daje mu nazwę domeny i HTTPS. Bez niego Guiderr jest dostępny bezpośrednio na porcie %s, co w domu w zupełności wystarcza.'
  M[webserver_found]='Znaleziono na tym serwerze: %s'
  M[webserver_question]='Serwer WWW'
  M[webserver_none]='Brak: otwieraj Guiderr bezpośrednio pod %s'
  M[webserver_caddy]='Caddy (HTTPS konfigurowany automatycznie)'
  M[domain_needed]='--domain jest wymagane przy --webserver %s.'
  M[ask_domain]='Nazwa domeny dla Guiderr (np. %s)'
  M[bad_domain]='To nie wygląda na nazwę domeny: %s'
  M[https_info]='HTTPS wymaga, aby domena wskazywała na ten serwer, a porty 80 i 443 były otwarte z internetu.'
  M[https_question]='Skonfigurować HTTPS z darmowym certyfikatem Let’s Encrypt?'
  M[ask_email]='E-mail dla Let’s Encrypt (powiadomienia o wygaśnięciu)'
  M[no_email]='Nie podano e-maila; HTTPS zostaje pominięty. Uruchom certbot później.'
  M[other_webserver]='%s też działa. Tylko jeden serwer WWW może używać portów 80 i 443.'
  M[step_summary]='Podsumowanie'
  M[sum_distro]='Dystrybucja:'
  M[sum_method]='Metoda:'
  M[sum_folder]='Folder:'
  M[sum_port]='Port:'
  M[sum_timezone]='Strefa czasowa:'
  M[sum_language]='Język:'
  M[sum_webserver]='Serwer WWW:'
  M[sum_none]='brak'
  M[sum_webserver_for]='%s dla %s (HTTPS: %s)'
  M[install_now]='Zainstalować teraz?'
  M[cancelled]='Anulowano.'
  M[docker_present]='Docker i Docker Compose są zainstalowane'
  M[step_install_docker]='Instalowanie Dockera'
  M[no_codename]='Nie znaleziono nazwy wydania dla repozytorium Dockera. Zainstaluj Dockera samodzielnie i uruchom instalator ponownie.'
  M[no_compose]='Docker Compose się nie zainstalował. Zainstaluj go i uruchom instalator ponownie.'
  M[docker_installed]='Docker jest zainstalowany'
  M[step_guiderr_docker]='Instalowanie Guiderr (Docker)'
  M[keep_compose]='Twój docker-compose.yml zostaje zachowany'
  M[step_start]='Uruchamianie najnowszego Guiderr'
  M[runs_container]='Guiderr działa jako kontener Guiderr (%s)'
  M[node_present]='Node.js %s jest zainstalowany'
  M[node_present_in]='Node.js %s jest zainstalowany w %s'
  M[step_node]='Instalowanie Node.js %s w %s'
  M[node_no_build]='Brak wersji Node.js dla %s.'
  M[node_not_found]='Nie znaleziono Node.js dla %s.'
  M[node_checksum]='Pobrany Node.js nie zgadza się z sumą kontrolną.'
  M[step_tools]='Instalowanie narzędzi'
  M[step_guiderr_node]='Instalowanie Guiderr (Node.js)'
  M[dir_not_empty]='%s nie jest pusty. Wybierz inny folder za pomocą --dir.'
  M[runs_service]='Guiderr działa jako usługa guiderr'
  M[step_build]='Budowanie najnowszego Guiderr'
  M[step_setup]='Konfigurowanie: %s'
  M[step_certbot]='Instalowanie Certbota'
  M[certbot_failed]='Nie udało się zainstalować Certbota. Skonfiguruj HTTPS samodzielnie później.'
  M[cert_ok]='Certyfikat HTTPS dla %s'
  M[cert_failed]='Certyfikat się nie powiódł. Sprawdź, czy %s wskazuje na ten serwer i czy porty 80 i 443 są otwarte,'
  M[cert_retry]='a potem uruchom: %s'
  M[caddy_https]='Caddy sam pobiera certyfikat HTTPS dla %s'
  M[firewall_opened]='Otwarto port(y) %s w %s'
  M[firewall_none]='Nie znaleziono aktywnej zapory (firewalld lub ufw).'
  M[health_ok]='Guiderr odpowiada na porcie %s'
  M[health_failed]='Guiderr nie odpowiedział w ciągu dwóch minut. Sprawdź dziennik (patrz niżej).'
  M[docker_missing]='Brak Dockera.'
  M[updated]='Guiderr jest zaktualizowany.'
  M[updated_text]='Administrator zobaczy nowości przy pierwszym logowaniu.'
  M[step_firewall]='Zapora'
  M[installed]='Guiderr jest zainstalowany.'
  M[open_url]='Otwórz %s, zaloguj się i wybierz Plex, Jellyfin lub Emby.'
  M[first_admin]='Pierwsze konto, które się zaloguje, zostaje administratorem.'
  M[files]='Pliki:'
  M[log]='Dziennik:'
  M[update]='Aktualizacja:'
  M[update_how]='uruchom instalator ponownie albo: %s'
  M[https_not_set]='HTTPS nie jest jeszcze skonfigurowany; zobacz komunikaty powyżej.'
  M[usage]='Instalator Guiderr

Użycie: install.sh [opcje]
        curl -fsSL %s/install.sh | sudo bash -s -- [opcje]

Bez opcji instalator pyta o wszystko, czego potrzebuje, i proponuje rozsądne wartości domyślne.

Opcje:
  --lang CODE              Język instalatora i Guiderr: en (UK), en-US, da, de, es, fr,
                           it, nl, no, pl, pt, fi lub sv (domyślnie: pytanie, propozycja z systemu)
  --method docker|node     Uruchom Guiderr w Dockerze (domyślnie) lub jako usługę Node.js
  --distro NAME            Pomiń wykrywanie: debian, fedora, rhel, arch, suse lub alpine
  --webserver NAME         Reverse proxy przed Guiderr: none, nginx, apache lub caddy
  --domain NAME            Nazwa domeny dla serwera WWW, np. media.example.com
  --email ADDRESS          E-mail dla Let’s Encrypt (Nginx i Apache)
  --no-https               Nie konfiguruj HTTPS
  --port PORT              Port, na którym nasłuchuje Guiderr (domyślnie 3000)
  --dir PATH               Folder instalacji (domyślnie /opt/guiderr)
  --timezone ZONE          Strefa czasowa, np. Europe/Warsaw (domyślnie: strefa serwera)
  --update                 Tylko zaktualizuj istniejącą instalację do najnowszej wersji
  -y, --yes                Nie pytaj; użyj podanych opcji i wartości domyślnych dla reszty
  --dry-run                Pokaż, co zostałoby zrobione, bez zmieniania czegokolwiek
  -h, --help               Pokaż tę pomoc'
}
# <<< Message catalogue

usage() { msg usage "$RAW_URL"; echo; }

while [ $# -gt 0 ]; do
  case "$1" in
    --method) METHOD="${2:-}"; shift 2 ;;
    --distro) DISTRO="${2:-}"; shift 2 ;;
    --webserver) WEBSERVER="${2:-}"; shift 2 ;;
    --domain) DOMAIN="${2:-}"; shift 2 ;;
    --email) EMAIL="${2:-}"; shift 2 ;;
    --no-https) HTTPS="no"; shift ;;
    --port) PORT="${2:-}"; shift 2 ;;
    --dir) INSTALL_DIR="${2:-}"; shift 2 ;;
    --timezone) TIMEZONE="${2:-}"; shift 2 ;;
    --lang | --language) UI_LANG="${2:-}"; shift 2 ;;
    --update) UPDATE_ONLY=1; shift ;;
    -y | --yes) ASSUME_YES=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    -h | --help) SHOW_HELP=1; shift ;;
    *) BAD_OPTION="$1"; break ;;
  esac
done

# The language given with --lang, or else the one from the system locale until the menu below.
LANG_GIVEN=0
if [ -n "$UI_LANG" ]; then
  wanted="$UI_LANG"
  UI_LANG="$(parse_lang "$wanted")"
  if [ -z "$UI_LANG" ]; then UI_LANG="$(detect_lang)"; load_messages; die "$(msg opt_lang "$wanted" "${LANG_CODES[*]}")"; fi
  LANG_GIVEN=1
else
  UI_LANG="$(detect_lang)"
fi
load_messages

if [ "$SHOW_HELP" -eq 1 ]; then usage; exit 0; fi
if [ -n "$BAD_OPTION" ]; then usage >&2; die "$(msg opt_unknown "$BAD_OPTION")"; fi
case "$METHOD" in "" | docker | node) ;; *) die "$(msg opt_method)" ;; esac
case "$DISTRO" in "" | debian | fedora | rhel | arch | suse | alpine) ;; *) die "$(msg opt_distro)" ;; esac
case "$WEBSERVER" in "" | none | nginx | apache | caddy) ;; apache2 | httpd) WEBSERVER="apache" ;; *) die "$(msg opt_webserver)" ;; esac
if [ -n "$PORT" ] && ! [[ "$PORT" =~ ^[0-9]+$ && "$PORT" -ge 1 && "$PORT" -le 65535 ]]; then die "$(msg opt_port)"; fi

# --- Questions --------------------------------------------------------------
# Answers are read from the terminal, so this also works when the script is piped into bash.

# GUIDERR_INPUT is for testing: a file with the answers, one per line.
TTY="${GUIDERR_INPUT:-}"
if [ "$ASSUME_YES" -eq 0 ] && [ -z "$TTY" ]; then
  if [ -t 0 ]; then TTY="/dev/stdin"; elif { : </dev/tty; } 2>/dev/null; then TTY="/dev/tty"; else ASSUME_YES=1; fi
fi
[ -n "$TTY" ] && [ "$ASSUME_YES" -eq 0 ] && exec 3<"$TTY"

# ask "Question" "default" -> REPLY
ask() {
  REPLY="$2"
  [ "$ASSUME_YES" -eq 1 ] && return 0
  local answer
  if [ -n "$2" ]; then printf '    %s %s[%s]%s: ' "$1" "$DIM" "$2" "$RESET"; else printf '    %s: ' "$1"; fi
  IFS= read -r answer <&3 || true
  [ -n "$answer" ] && REPLY="$answer"
  return 0
}

# confirm "Question" y|n -> exit status
confirm() {
  local def="$2" answer hint yes
  hint="$(msg yes_default)"
  [ "$def" = "n" ] && hint="$(msg no_default)"
  if [ "$ASSUME_YES" -eq 1 ]; then [ "$def" = "y" ]; return; fi
  printf '    %s %s%s%s ' "$1" "$DIM" "$hint" "$RESET"
  IFS= read -r answer <&3 || true
  [ -z "$answer" ] && { [ "$def" = "y" ]; return; }
  yes="$(msg yes_letters)"
  [[ "${answer:0:1}" == [Yy$yes] ]]
}

# choose "Question" default_value value1 "label1" value2 "label2" … -> CHOICE
choose() {
  local question="$1" def="$2"; shift 2
  local values=() labels=() i defnum=1 answer
  while [ $# -gt 0 ]; do values+=("$1"); labels+=("$2"); shift 2; done
  for i in "${!values[@]}"; do [ "${values[$i]}" = "$def" ] && defnum=$((i + 1)); done
  CHOICE="${values[$((defnum - 1))]}"
  [ "$ASSUME_YES" -eq 1 ] && return 0
  local width="${#values[@]}"; width="${#width}"   # digits in the highest number, to line up the labels
  printf '    %s\n' "$question"
  for i in "${!values[@]}"; do
    if [ $((i + 1)) -eq "$defnum" ]; then
      printf '      %s%*d)%s %s %s%s%s\n' "$BOLD" "$width" $((i + 1)) "$RESET" "${labels[$i]}" "$DIM" "$(msg default_mark)" "$RESET"
    else
      printf '      %s%*d)%s %s\n' "$BOLD" "$width" $((i + 1)) "$RESET" "${labels[$i]}"
    fi
  done
  while true; do
    printf '    %s %s[%d]%s: ' "$(msg choose_prompt "${#values[@]}")" "$DIM" "$defnum" "$RESET"
    IFS= read -r answer <&3 || true
    answer="${answer:-$defnum}"
    if [[ "$answer" =~ ^[0-9]+$ ]] && [ "$answer" -ge 1 ] && [ "$answer" -le "${#values[@]}" ]; then
      CHOICE="${values[$((answer - 1))]}"
      return 0
    fi
  done
}

# --- Running commands ---------------------------------------------------------

run() {
  if [ "$DRY_RUN" -eq 1 ]; then printf '    %s+ %s%s\n' "$DIM" "$*" "$RESET"; return 0; fi
  "$@"
}

# write_file PATH < content (backs up a file it replaces, once)
write_file() {
  local path="$1" content
  content="$(cat)"
  if [ "$DRY_RUN" -eq 1 ]; then
    printf '    %s+ write %s:%s\n' "$DIM" "$path" "$RESET"
    printf '%s\n' "$content" | sed 's/^/        /'
    return 0
  fi
  mkdir -p "$(dirname "$path")"
  if [ -f "$path" ] && [ ! -f "$path.guiderr-backup" ] && [ "$(cat "$path")" != "$content" ]; then
    cp -p "$path" "$path.guiderr-backup"
  fi
  printf '%s\n' "$content" >"$path"
}

have() { command -v "$1" >/dev/null 2>&1; }

version_ok() { # version_ok 22.18.0 -> true when >= 22.18
  local major minor
  IFS=. read -r major minor _ <<<"${1#v}"
  [ "${major:-0}" -gt 22 ] || { [ "${major:-0}" -eq 22 ] && [ "${minor:-0}" -ge 18 ]; }
}

has_systemd() { [ -d /run/systemd/system ] && have systemctl; }

# Starts a service now and at boot.
service_enable() {
  if has_systemd; then
    run systemctl enable --now "$1"
  elif have rc-update; then
    run rc-update add "$1" default
    run rc-service "$1" start || true
  else
    warn "$(msg service_fail "$1")"
  fi
}

service_reload() {
  if has_systemd; then
    run systemctl reload-or-restart "$1"
  elif have rc-service; then
    run rc-service "$1" reload || run rc-service "$1" restart
  fi
}

service_restart() {
  if has_systemd; then run systemctl restart "$1"; elif have rc-service; then run rc-service "$1" restart; fi
}

service_active() {
  if has_systemd; then systemctl is-active --quiet "$1" 2>/dev/null; elif have rc-service; then rc-service "$1" status >/dev/null 2>&1; else return 1; fi
}

APT_UPDATED=0
pkg_install() {
  case "$DISTRO" in
    debian)
      if [ "$APT_UPDATED" -eq 0 ]; then run apt-get update -qq; APT_UPDATED=1; fi
      run env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "$@"
      ;;
    fedora | rhel) run dnf install -y -q "$@" ;;
    arch) run pacman -Syu --needed --noconfirm "$@" ;;
    suse) run zypper --non-interactive --quiet install "$@" ;;
    alpine) run apk add --no-cache "$@" ;;
  esac
}

# set_env FILE KEY VALUE: sets KEY=VALUE in a .env file.
set_env() {
  local file="$1" key="$2" value="$3"
  if [ "$DRY_RUN" -eq 1 ]; then printf '    %s+ set %s=%s in %s%s\n' "$DIM" "$key" "$value" "$file" "$RESET"; return 0; fi
  touch "$file"
  if grep -q "^${key}=" "$file"; then
    sed -i "s|^${key}=.*|${key}=${value}|" "$file"
  else
    printf '%s=%s\n' "$key" "$value" >>"$file"
  fi
}

# compose_add_language FILE: a docker-compose.yml from before 1.9 does not pass the language on to Guiderr.
compose_add_language() {
  local file="$1"
  grep -qs 'GUIDERR_LANGUAGE' "$file" && return 0
  if [ "$DRY_RUN" -eq 1 ]; then printf '    %s+ add GUIDERR_LANGUAGE to %s%s\n' "$DIM" "$file" "$RESET"; return 0; fi
  sed -i 's|^\([[:space:]]*\)TZ: .*$|&\n\1GUIDERR_LANGUAGE: ${GUIDERR_LANGUAGE:-}|' "$file"
}

# unit_set_language FILE CODE: sets Environment=GUIDERR_LANGUAGE in the systemd unit.
unit_set_language() {
  local file="$1" lang="$2"
  if [ "$DRY_RUN" -eq 1 ]; then printf '    %s+ set Environment=GUIDERR_LANGUAGE=%s in %s%s\n' "$DIM" "$lang" "$file" "$RESET"; return 0; fi
  [ -f "$file" ] || return 0
  if grep -q '^Environment=GUIDERR_LANGUAGE=' "$file"; then
    sed -i "s|^Environment=GUIDERR_LANGUAGE=.*|Environment=GUIDERR_LANGUAGE=$lang|" "$file"
  elif grep -q '^Environment=TZ=' "$file"; then
    sed -i "/^Environment=TZ=/a Environment=GUIDERR_LANGUAGE=$lang" "$file"
  else
    sed -i "/^\[Service\]/a Environment=GUIDERR_LANGUAGE=$lang" "$file"
  fi
}

# --- Checks -------------------------------------------------------------------

if [ "$DRY_RUN" -eq 0 ]; then
  [ "$(uname -s)" = "Linux" ] || die "$(msg not_linux "$REPO_URL/blob/main/docs/GUIDE.md")"
  if [ "$(id -u)" -ne 0 ]; then
    if [ -f "$0" ] && have sudo; then exec sudo bash "$0" "${ORIGINAL_ARGS[@]}"; fi
    die "$(msg need_root "curl -fsSL $RAW_URL/install.sh | sudo bash")"
  fi
  have curl || die "$(msg no_curl)"
fi

ARCH="$(uname -m)"
# A Raspberry Pi can run a 64-bit kernel under a 32-bit system, which then cannot run 64-bit programs.
case "$ARCH" in
  arm64) ARCH="aarch64" ;;
  aarch64) if [ "$(getconf LONG_BIT 2>/dev/null || echo 64)" = "32" ]; then ARCH="armv7l"; fi ;;
esac

# --- Language -------------------------------------------------------------------

# An existing installation suggests the language it already has.
LANG_CHOSEN="$LANG_GIVEN"
if [ "$LANG_GIVEN" -eq 0 ]; then
  existing_lang="$(grep -hs -e '^GUIDERR_LANGUAGE=' -e '^Environment=GUIDERR_LANGUAGE=' "$INSTALL_DIR/.env" /etc/systemd/system/guiderr.service | head -n 1 | sed 's/.*GUIDERR_LANGUAGE=//' || true)"
  existing_lang="$(parse_lang "$existing_lang")"
  if [ -n "$existing_lang" ]; then UI_LANG="$existing_lang"; load_messages; fi
fi

printf '\n%s%s%s\n' "$BOLD" "$(msg title)" "$RESET"

if [ "$LANG_GIVEN" -eq 0 ] && [ "$ASSUME_YES" -eq 0 ]; then
  LANG_CHOSEN=1
  step "$(msg step_language)"
  lang_args=()
  for code in "${LANG_CODES[@]}"; do lang_args+=("$code" "$(lang_name "$code")"); done
  choose "$(msg language_question)" "$UI_LANG" "${lang_args[@]}"
  UI_LANG="$CHOICE"
  load_messages
fi
ok "$(msg language_ok "$(lang_name "$UI_LANG")")"
[ "$DRY_RUN" -eq 1 ] && warn "$(msg dry_run)"

# --- Distribution -------------------------------------------------------------

OS_ID=""; OS_LIKE=""; OS_NAME=""; OS_VERSION=""; OS_CODENAME=""; OS_UBUNTU_CODENAME=""; OS_DEBIAN_CODENAME=""
if [ -r "$OS_RELEASE" ]; then
  # shellcheck disable=SC1090
  eval "$(
    . "$OS_RELEASE"
    printf 'OS_ID=%q OS_LIKE=%q OS_NAME=%q OS_VERSION=%q OS_CODENAME=%q OS_UBUNTU_CODENAME=%q OS_DEBIAN_CODENAME=%q\n' \
      "${ID:-}" "${ID_LIKE:-}" "${PRETTY_NAME:-${NAME:-}}" "${VERSION_ID:-}" "${VERSION_CODENAME:-}" "${UBUNTU_CODENAME:-}" "${DEBIAN_CODENAME:-}"
  )"
fi

detect_distro() {
  local words=" $OS_ID $OS_LIKE "
  case "$words" in
    *" alpine "*) echo alpine ;;
    *" arch "* | *" archlinux "* | *" manjaro "* | *" endeavouros "*) echo arch ;;
    *" suse "* | *" opensuse "* | *" sles "* | *opensuse-*) echo suse ;;
    *" fedora "*) if [ "$OS_ID" = "fedora" ]; then echo fedora; else echo rhel; fi ;;
    *" rhel "* | *" centos "*) echo rhel ;;
    *" debian "* | *" ubuntu "*) echo debian ;;
    *) echo "" ;;
  esac
}

step "$(msg step_distro)"
DETECTED="$(detect_distro)"
if [ -z "$DISTRO" ]; then
  if [ -n "$DETECTED" ]; then
    info "$(msg detected "${OS_NAME:-$OS_ID}")"
    DISTRO="$DETECTED"
    if [ "$ASSUME_YES" -eq 0 ] && ! confirm "$(msg is_right)" y; then DISTRO=""; fi
  else
    [ "$ASSUME_YES" -eq 1 ] && die "$(msg no_distro_yes)"
    warn "$(msg no_distro "${OS_NAME:-?}")"
  fi
  if [ -z "$DISTRO" ]; then
    choose "$(msg which_linux)" "${DETECTED:-debian}" \
      debian "$(msg distro_debian)" \
      fedora "Fedora" \
      rhel "$(msg distro_list "RHEL, Rocky Linux, AlmaLinux" "CentOS Stream")" \
      arch "$(msg distro_list "Arch Linux, Manjaro" "EndeavourOS")" \
      suse "$(msg distro_list "openSUSE Leap, openSUSE Tumbleweed" "SLES")" \
      alpine "Alpine Linux"
    DISTRO="$CHOICE"
  fi
fi
ok "$(msg using_family "$DISTRO")"

# --- Existing installation ------------------------------------------------------

EXISTING=""
# .git first: the Node.js installation is a clone of the repository, which has a docker-compose.yml too.
if [ -d "$INSTALL_DIR/.git" ]; then EXISTING="node"; elif [ -f "$INSTALL_DIR/docker-compose.yml" ]; then EXISTING="docker"; fi

if [ -n "$EXISTING" ] && [ "$UPDATE_ONLY" -eq 0 ]; then
  step "$(msg step_existing)"
  info "$(msg already_installed "$INSTALL_DIR" "$EXISTING")"
  if confirm "$(msg only_update)" y; then UPDATE_ONLY=1; fi
fi
if [ "$UPDATE_ONLY" -eq 1 ]; then
  [ -n "$EXISTING" ] || die "$(msg no_installation "$INSTALL_DIR")"
  METHOD="$EXISTING"
fi

# --- Choices --------------------------------------------------------------------

if [ "$UPDATE_ONLY" -eq 0 ]; then
  step "$(msg step_method)"
  DOCKER_OK=1
  case "$ARCH" in x86_64 | aarch64) ;; *) DOCKER_OK=0 ;; esac
  # Neither the Docker image nor Node.js 24 exists for 32-bit ARM; only a Node.js already there can run Guiderr.
  case "$ARCH" in
    armv*) if ! { have node && version_ok "$(node -v)"; }; then die "$(msg arm32 "$ARCH")"; fi ;;
  esac
  if [ -z "$METHOD" ]; then
    if [ "$DISTRO" = "alpine" ]; then
      METHOD="docker"
    elif [ "$DOCKER_OK" -eq 0 ]; then
      info "$(msg docker_x86_only "$ARCH")"
      METHOD="node"
    else
      choose "$(msg install_with)" docker \
        docker "$(msg method_docker)" \
        node "$(msg method_node)"
      METHOD="$CHOICE"
    fi
  fi
  [ "$METHOD" = "docker" ] && [ "$DOCKER_OK" -eq 0 ] && die "$(msg docker_arch "$ARCH")"
  [ "$METHOD" = "node" ] && [ "$DISTRO" = "alpine" ] && die "$(msg alpine_docker)"
  [ "$METHOD" = "node" ] && [ "$DRY_RUN" -eq 0 ] && ! has_systemd && die "$(msg node_systemd)"
  ok "$(msg method_ok "$METHOD")"

  # Port and time zone
  if [ -z "$PORT" ]; then ask "$(msg ask_port)" 3000; PORT="$REPLY"; fi
  [[ "$PORT" =~ ^[0-9]+$ ]] || die "$(msg port_number)"
  if [ -z "$TIMEZONE" ]; then
    detected_tz=""
    if have timedatectl; then detected_tz="$(timedatectl show -p Timezone --value 2>/dev/null || true)"; fi
    if [ -z "$detected_tz" ] && [ -L /etc/localtime ]; then detected_tz="$(readlink /etc/localtime | sed 's|.*/zoneinfo/||' || true)"; fi
    if [ -z "$detected_tz" ] && [ -r /etc/timezone ]; then detected_tz="$(cat /etc/timezone)"; fi
    ask "$(msg ask_timezone)" "${detected_tz:-UTC}"
    TIMEZONE="$REPLY"
  fi

  # Web server
  step "$(msg step_webserver)"
  installed=""
  if have nginx; then installed="nginx"; elif have apache2 || have httpd; then installed="apache"; elif have caddy; then installed="caddy"; fi
  if [ -z "$WEBSERVER" ]; then
    para "$(msg webserver_info "$PORT")"
    [ -n "$installed" ] && info "$(msg webserver_found "$installed")"
    choose "$(msg webserver_question)" "${installed:-none}" \
      none "$(msg webserver_none "http://<server-ip>:$PORT")" \
      nginx "Nginx" \
      apache "Apache (apache2 / httpd)" \
      caddy "$(msg webserver_caddy)"
    WEBSERVER="$CHOICE"
  fi
  if [ "$WEBSERVER" != "none" ]; then
    while [ -z "$DOMAIN" ]; do
      [ "$ASSUME_YES" -eq 1 ] && die "$(msg domain_needed "$WEBSERVER")"
      ask "$(msg ask_domain "media.example.com")" ""
      DOMAIN="$REPLY"
    done
    [[ "$DOMAIN" =~ ^[A-Za-z0-9.-]+$ ]] || die "$(msg bad_domain "$DOMAIN")"
    if [ -z "$HTTPS" ]; then
      para "$(msg https_info)"
      if confirm "$(msg https_question)" y; then HTTPS="yes"; else HTTPS="no"; fi
    fi
    if [ "$HTTPS" = "yes" ] && [ "$WEBSERVER" != "caddy" ] && [ -z "$EMAIL" ]; then
      ask "$(msg ask_email)" ""
      EMAIL="$REPLY"
      [ -n "$EMAIL" ] || { warn "$(msg no_email)"; HTTPS="no"; }
    fi
    for other in nginx apache caddy; do
      [ "$other" = "$WEBSERVER" ] && continue
      svc="$other"; [ "$other" = "apache" ] && svc="$([ "$DISTRO" = "fedora" ] || [ "$DISTRO" = "rhel" ] || [ "$DISTRO" = "arch" ] && echo httpd || echo apache2)"
      if service_active "$svc"; then warn "$(msg other_webserver "$other")"; fi
    done
  fi
  [ -n "$HTTPS" ] || HTTPS="no"

  step "$(msg step_summary)"
  summary_line() { printf '    %s%s %s\n' "$1" "$(printf '%*s' $((17 - $(text_width "$1"))) '')" "$2"; }
  summary_line "$(msg sum_distro)" "$DISTRO (${OS_NAME:-?})"
  summary_line "$(msg sum_method)" "$METHOD"
  summary_line "$(msg sum_folder)" "$INSTALL_DIR"
  summary_line "$(msg sum_port)" "$PORT"
  summary_line "$(msg sum_timezone)" "$TIMEZONE"
  summary_line "$(msg sum_language)" "$(lang_name "$UI_LANG")"
  if [ "$WEBSERVER" = "none" ]; then
    summary_line "$(msg sum_webserver)" "$(msg sum_none)"
  else
    summary_line "$(msg sum_webserver)" "$(msg sum_webserver_for "$WEBSERVER" "$DOMAIN" "$HTTPS")"
  fi
  if [ "$ASSUME_YES" -eq 0 ]; then confirm "$(msg install_now)" y || die "$(msg cancelled)"; fi
fi

# --- Docker -------------------------------------------------------------------

COMPOSE=(docker compose)

install_docker() {
  if have docker && docker compose version >/dev/null 2>&1; then
    ok "$(msg docker_present)"
    service_enable docker
    return
  fi
  step "$(msg step_install_docker)"
  case "$DISTRO" in
    debian)
      local base codename
      case " $OS_ID $OS_LIKE " in
        *" ubuntu "*) base="ubuntu"; codename="${OS_UBUNTU_CODENAME:-$OS_CODENAME}" ;;
        *) base="debian"; codename="${OS_DEBIAN_CODENAME:-$OS_CODENAME}" ;;
      esac
      [ -n "$codename" ] || die "$(msg no_codename)"
      pkg_install ca-certificates curl
      run install -m 0755 -d /etc/apt/keyrings
      run curl -fsSL "https://download.docker.com/linux/$base/gpg" -o /etc/apt/keyrings/docker.asc
      run chmod a+r /etc/apt/keyrings/docker.asc
      write_file /etc/apt/sources.list.d/docker.list <<EOF
deb [arch=$(dpkg --print-architecture 2>/dev/null || echo amd64) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/$base $codename stable
EOF
      APT_UPDATED=0
      pkg_install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
      ;;
    fedora | rhel)
      local repo="fedora"
      if [ "$DISTRO" = "rhel" ]; then if [ "$OS_ID" = "rhel" ]; then repo="rhel"; else repo="centos"; fi; fi
      run curl -fsSL "https://download.docker.com/linux/$repo/docker-ce.repo" -o /etc/yum.repos.d/docker-ce.repo
      # --allowerasing replaces podman-docker and runc where they are installed.
      run dnf install -y -q --allowerasing docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
      ;;
    arch) pkg_install docker docker-compose ;;
    suse) pkg_install docker docker-compose ;;
    alpine) pkg_install docker docker-cli-compose ;;
  esac
  service_enable docker
  if [ "$DRY_RUN" -eq 0 ] && ! docker compose version >/dev/null 2>&1; then
    if have docker-compose; then COMPOSE=(docker-compose); else die "$(msg no_compose)"; fi
  fi
  ok "$(msg docker_installed)"
}

install_with_docker() {
  install_docker
  step "$(msg step_guiderr_docker)"
  run mkdir -p "$INSTALL_DIR/data"
  run chown "$CONTAINER_UID:$CONTAINER_UID" "$INSTALL_DIR/data"
  if [ -f "$INSTALL_DIR/docker-compose.yml" ]; then
    info "$(msg keep_compose)"
  else
    run curl -fsSL "$RAW_URL/docker-compose.yml" -o "$INSTALL_DIR/docker-compose.yml"
  fi
  compose_add_language "$INSTALL_DIR/docker-compose.yml"
  # Behind a web server, the port is only opened on this machine.
  if [ "$WEBSERVER" != "none" ]; then
    run sed -i 's|- "\${PORT:-3000}:3000"|- "127.0.0.1:${PORT:-3000}:3000"|' "$INSTALL_DIR/docker-compose.yml"
  else
    run sed -i 's|- "127.0.0.1:\${PORT:-3000}:3000"|- "${PORT:-3000}:3000"|' "$INSTALL_DIR/docker-compose.yml"
  fi
  set_env "$INSTALL_DIR/.env" PORT "$PORT"
  set_env "$INSTALL_DIR/.env" TZ "$TIMEZONE"
  set_env "$INSTALL_DIR/.env" GUIDERR_LANGUAGE "$UI_LANG"
  update_docker
}

update_docker() {
  step "$(msg step_start)"
  if [ "$DRY_RUN" -eq 0 ]; then cd "$INSTALL_DIR"; fi
  run "${COMPOSE[@]}" pull
  run "${COMPOSE[@]}" up -d
  run docker image prune -f >/dev/null || true
  ok "$(msg runs_container "$IMAGE")"
}

# --- Node.js --------------------------------------------------------------------

NODE_BIN=""

install_node_runtime() {
  if have node && version_ok "$(node -v)"; then
    NODE_BIN="$(dirname "$(command -v node)")"
    ok "$(msg node_present "$(node -v)")"
    return
  fi
  if [ -x "$NODE_PRIVATE_DIR/bin/node" ] && version_ok "$("$NODE_PRIVATE_DIR/bin/node" -v)"; then
    NODE_BIN="$NODE_PRIVATE_DIR/bin"
    ok "$(msg node_present_in "$("$NODE_BIN/node" -v)" "$NODE_PRIVATE_DIR")"
    return
  fi
  step "$(msg step_node "24" "$NODE_PRIVATE_DIR")"
  local narch file sum tmp
  case "$ARCH" in
    x86_64) narch="x64" ;;
    aarch64) narch="arm64" ;;
    *) die "$(msg node_no_build "$ARCH")" ;;
  esac
  NODE_BIN="$NODE_PRIVATE_DIR/bin"
  if [ "$DRY_RUN" -eq 1 ]; then run curl -fsSL "$NODE_DIST/node-v24.x.y-linux-$narch.tar.xz"; return; fi
  read -r sum file < <(curl -fsSL "$NODE_DIST/SHASUMS256.txt" | grep -E " node-v[0-9.]+-linux-$narch\.tar\.xz$") || true
  [ -n "$file" ] || die "$(msg node_not_found "linux-$narch")"
  tmp="$(mktemp -d)"
  curl -fsSL "$NODE_DIST/$file" -o "$tmp/$file"
  (cd "$tmp" && echo "$sum  $file" | sha256sum -c --quiet) || die "$(msg node_checksum)"
  rm -rf "$NODE_PRIVATE_DIR"
  mkdir -p "$NODE_PRIVATE_DIR"
  tar -xJf "$tmp/$file" -C "$NODE_PRIVATE_DIR" --strip-components=1
  rm -rf "$tmp"
  ok "Node.js $("$NODE_BIN/node" -v)"
}

as_service_user() {
  local cmd="cd '$INSTALL_DIR' && $*"
  if [ "$DRY_RUN" -eq 1 ]; then printf '    %s+ (as %s) %s%s\n' "$DIM" "$SERVICE_USER" "$*" "$RESET"; return 0; fi
  if have runuser; then
    runuser -u "$SERVICE_USER" -- env -u XDG_CONFIG_HOME HOME="$INSTALL_DIR" PATH="$NODE_BIN:$PATH" sh -c "$cmd"
  else
    su -s /bin/sh "$SERVICE_USER" -c "unset XDG_CONFIG_HOME; HOME='$INSTALL_DIR' PATH='$NODE_BIN:$PATH'; export HOME PATH; $cmd"
  fi
}

install_with_node() {
  step "$(msg step_tools)"
  case "$DISTRO" in
    debian) pkg_install git curl ca-certificates tar xz-utils ;;
    *) pkg_install git curl ca-certificates tar xz ;;
  esac
  install_node_runtime

  step "$(msg step_guiderr_node)"
  if ! id "$SERVICE_USER" >/dev/null 2>&1; then
    run useradd --system --home-dir "$INSTALL_DIR" --shell "$(command -v nologin || echo /bin/false)" "$SERVICE_USER"
  fi
  if [ ! -d "$INSTALL_DIR/.git" ]; then
    if [ -d "$INSTALL_DIR" ] && [ -n "$(ls -A "$INSTALL_DIR" 2>/dev/null)" ]; then die "$(msg dir_not_empty "$INSTALL_DIR")"; fi
    run mkdir -p "$INSTALL_DIR"
    run chown "$SERVICE_USER:$SERVICE_USER" "$INSTALL_DIR"
    as_service_user "git clone --depth 1 --branch main '$REPO_URL.git' ."
  fi
  update_node_app

  write_file /etc/systemd/system/guiderr.service <<EOF
[Unit]
Description=Guiderr
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$SERVICE_USER
WorkingDirectory=$INSTALL_DIR
Environment=NODE_ENV=production
Environment=PORT=$PORT
Environment=HOST=$([ "$WEBSERVER" = "none" ] && echo 0.0.0.0 || echo 127.0.0.1)
Environment=TZ=$TIMEZONE
Environment=GUIDERR_LANGUAGE=$UI_LANG
ExecStart=$NODE_BIN/node server.ts
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full

[Install]
WantedBy=multi-user.target
EOF
  run systemctl daemon-reload
  run systemctl enable guiderr
  run systemctl restart guiderr
  ok "$(msg runs_service)"
}

update_node_app() {
  [ -n "$NODE_BIN" ] || install_node_runtime
  step "$(msg step_build)"
  as_service_user "git fetch --depth 1 origin main && git reset --hard origin/main"
  as_service_user "npm ci --no-audit --no-fund --loglevel=error && npm run build"
}

# --- Web servers ------------------------------------------------------------------

selinux_allow_proxy() {
  if have getenforce && [ "$(getenforce 2>/dev/null)" != "Disabled" ] && have setsebool; then
    run setsebool -P httpd_can_network_connect 1
  fi
}

setup_nginx() {
  step "$(msg step_setup "Nginx")"
  have nginx || pkg_install nginx
  local conf
  case "$DISTRO" in
    debian) conf="/etc/nginx/sites-available/guiderr.conf" ;;
    alpine) conf="/etc/nginx/http.d/guiderr.conf" ;;
    *) conf="/etc/nginx/conf.d/guiderr.conf" ;;
  esac
  write_file "$conf" <<EOF
# Guiderr, written by install.sh
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;

    client_max_body_size 10M;   # room for logo uploads

    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 300s;
    }
}
EOF
  if [ "$DISTRO" = "debian" ]; then run ln -sf "$conf" /etc/nginx/sites-enabled/guiderr.conf; fi
  # Arch's stock nginx.conf does not read conf.d.
  if [ "$DISTRO" = "arch" ] && ! grep -q 'conf\.d/\*\.conf' /etc/nginx/nginx.conf 2>/dev/null; then
    run sed -i '0,/^\s*http\s*{/s||&\n    include /etc/nginx/conf.d/*.conf;|' /etc/nginx/nginx.conf
  fi
  selinux_allow_proxy
  run nginx -t
  service_enable nginx
  service_reload nginx
  if [ "$HTTPS" = "yes" ]; then
    case "$DISTRO" in
      arch | alpine) install_certbot certbot certbot-nginx ;;
      *) install_certbot certbot python3-certbot-nginx ;;
    esac
    run_certbot --nginx
  fi
}

apache_service() {
  case "$DISTRO" in fedora | rhel | arch) echo httpd ;; *) echo apache2 ;; esac
}

setup_apache() {
  step "$(msg step_setup "Apache")"
  local svc conf
  svc="$(apache_service)"
  case "$DISTRO" in
    debian) pkg_install apache2 ;;
    fedora | rhel) pkg_install httpd ;;
    arch) pkg_install apache ;;
    suse) pkg_install apache2 ;;
    alpine) pkg_install apache2 apache2-proxy ;;
  esac
  case "$DISTRO" in
    debian) conf="/etc/apache2/sites-available/guiderr.conf" ;;
    fedora | rhel) conf="/etc/httpd/conf.d/guiderr.conf" ;;
    arch) conf="/etc/httpd/conf/extra/guiderr.conf" ;;
    suse) conf="/etc/apache2/vhosts.d/guiderr.conf" ;;
    alpine) conf="/etc/apache2/conf.d/guiderr.conf" ;;
  esac
  write_file "$conf" <<EOF
# Guiderr, written by install.sh
<VirtualHost *:80>
    ServerName $DOMAIN

    ProxyPreserveHost On
    ProxyPass / http://127.0.0.1:$PORT/
    ProxyPassReverse / http://127.0.0.1:$PORT/
    RequestHeader set X-Forwarded-Proto expr=%{REQUEST_SCHEME}
    LimitRequestBody 10485760
</VirtualHost>
EOF
  case "$DISTRO" in
    debian)
      run a2enmod -q proxy proxy_http headers
      run a2ensite -q guiderr
      ;;
    suse)
      for mod in proxy proxy_http headers; do run a2enmod "$mod"; done
      ;;
    arch)
      run sed -i -E 's/^#(LoadModule (proxy_module|proxy_http_module|headers_module) )/\1/' /etc/httpd/conf/httpd.conf
      if ! grep -q 'conf/extra/guiderr.conf' /etc/httpd/conf/httpd.conf 2>/dev/null; then
        if [ "$DRY_RUN" -eq 1 ]; then run append "Include conf/extra/guiderr.conf" to /etc/httpd/conf/httpd.conf; else echo 'Include conf/extra/guiderr.conf' >>/etc/httpd/conf/httpd.conf; fi
      fi
      ;;
  esac
  selinux_allow_proxy
  if have apachectl; then run apachectl -t; elif have apache2ctl; then run apache2ctl -t; fi
  service_enable "$svc"
  service_reload "$svc"
  if [ "$HTTPS" = "yes" ]; then
    case "$DISTRO" in
      arch | alpine) install_certbot certbot certbot-apache ;;
      fedora | rhel) install_certbot certbot python3-certbot-apache mod_ssl ;;
      *) install_certbot certbot python3-certbot-apache ;;
    esac
    run_certbot --apache
  fi
}

install_certbot() {
  step "$(msg step_certbot)"
  if [ "$DISTRO" = "rhel" ]; then
    if [ "$OS_ID" = "rhel" ]; then
      run dnf install -y -q "https://dl.fedoraproject.org/pub/epel/epel-release-latest-${OS_VERSION%%.*}.noarch.rpm" || true
    else
      pkg_install epel-release
    fi
  fi
  pkg_install "$@" || { warn "$(msg certbot_failed)"; HTTPS="failed"; }
}

run_certbot() {
  [ "$HTTPS" = "yes" ] || return 0
  if run certbot "$1" --non-interactive --agree-tos --redirect -m "$EMAIL" -d "$DOMAIN"; then
    ok "$(msg cert_ok "$DOMAIN")"
  else
    warn "$(msg cert_failed "$DOMAIN")"
    warn "$(msg cert_retry "certbot $1 -d $DOMAIN")"
    HTTPS="failed"
  fi
}

setup_caddy() {
  step "$(msg step_setup "Caddy")"
  if ! have caddy; then
    case "$DISTRO" in
      debian)
        if ! pkg_install caddy; then
          pkg_install debian-keyring debian-archive-keyring apt-transport-https curl gnupg
          if [ "$DRY_RUN" -eq 1 ]; then
            run curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key
          else
            curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
            curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' >/etc/apt/sources.list.d/caddy-stable.list
          fi
          APT_UPDATED=0
          pkg_install caddy
        fi
        ;;
      rhel)
        pkg_install 'dnf-command(copr)'
        run dnf copr enable -y @caddy/caddy
        pkg_install caddy
        ;;
      *) pkg_install caddy ;;
    esac
  fi
  local site="$DOMAIN"
  [ "$HTTPS" = "yes" ] || site="http://$DOMAIN"
  write_file /etc/caddy/guiderr.caddy <<EOF
# Guiderr, written by install.sh
$site {
    encode zstd gzip
    reverse_proxy 127.0.0.1:$PORT
}
EOF
  if ! grep -q 'import /etc/caddy/guiderr.caddy' /etc/caddy/Caddyfile 2>/dev/null; then
    if [ "$DRY_RUN" -eq 1 ]; then run append "import /etc/caddy/guiderr.caddy" to /etc/caddy/Caddyfile; else printf '\nimport /etc/caddy/guiderr.caddy\n' >>/etc/caddy/Caddyfile; fi
  fi
  selinux_allow_proxy
  run caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
  service_enable caddy
  service_reload caddy
  [ "$HTTPS" = "yes" ] && ok "$(msg caddy_https "$DOMAIN")"
  return 0
}

open_firewall() {
  local ports=("$@") p
  if have firewall-cmd && firewall-cmd --state >/dev/null 2>&1; then
    for p in "${ports[@]}"; do run firewall-cmd --quiet --permanent --add-port="$p/tcp"; done
    run firewall-cmd --quiet --reload
    ok "$(msg firewall_opened "${ports[*]}" firewalld)"
  elif have ufw && ufw status 2>/dev/null | grep -q "Status: active"; then
    for p in "${ports[@]}"; do run ufw allow "$p/tcp" >/dev/null; done
    ok "$(msg firewall_opened "${ports[*]}" ufw)"
  else
    info "$(msg firewall_none)"
  fi
}

wait_for_health() {
  [ "$DRY_RUN" -eq 1 ] && return 0
  local port="${PORT:-3000}" i
  for i in $(seq 1 60); do
    if curl -fsS "http://127.0.0.1:$port/api/health" >/dev/null 2>&1; then ok "$(msg health_ok "$port")"; return 0; fi
    sleep 2
  done
  warn "$(msg health_failed)"
}

# --- Run ------------------------------------------------------------------------

if [ "$UPDATE_ONLY" -eq 1 ]; then
  if [ "$METHOD" = "docker" ]; then
    if [ "$DRY_RUN" -eq 0 ]; then
      have docker || die "$(msg docker_missing)"
      docker compose version >/dev/null 2>&1 || COMPOSE=(docker-compose)
    fi
    PORT="$(grep -s '^PORT=' "$INSTALL_DIR/.env" | cut -d= -f2 || true)"
    compose_add_language "$INSTALL_DIR/docker-compose.yml"
    if [ "$LANG_CHOSEN" -eq 1 ]; then
      step "$(msg step_language)"
      set_env "$INSTALL_DIR/.env" GUIDERR_LANGUAGE "$UI_LANG"
      ok "$(msg language_saved "$(lang_name "$UI_LANG")" "$INSTALL_DIR/.env")"
      para "$(msg language_admin_note)"
    fi
    update_docker
  else
    if [ -x "$NODE_PRIVATE_DIR/bin/node" ]; then NODE_BIN="$NODE_PRIVATE_DIR/bin"; fi
    PORT="$(grep -s '^Environment=PORT=' /etc/systemd/system/guiderr.service | cut -d= -f3 || true)"
    if [ "$LANG_CHOSEN" -eq 1 ]; then
      step "$(msg step_language)"
      unit_set_language /etc/systemd/system/guiderr.service "$UI_LANG"
      run systemctl daemon-reload
      ok "$(msg language_saved "$(lang_name "$UI_LANG")" /etc/systemd/system/guiderr.service)"
      para "$(msg language_admin_note)"
    fi
    update_node_app
    run systemctl restart guiderr
  fi
  wait_for_health
  printf '\n%s%s%s %s\n\n' "$GREEN$BOLD" "$(msg updated)" "$RESET" "$(msg updated_text)"
  exit 0
fi

if [ "$METHOD" = "docker" ]; then install_with_docker; else install_with_node; fi
wait_for_health

case "$WEBSERVER" in
  nginx) setup_nginx ;;
  apache) setup_apache ;;
  caddy) setup_caddy ;;
esac

step "$(msg step_firewall)"
if [ "$WEBSERVER" = "none" ]; then open_firewall "$PORT"; else open_firewall 80 443; fi

if [ "$WEBSERVER" = "none" ]; then
  ip="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
  URL="http://${ip:-<server-ip>}:$PORT"
elif [ "$HTTPS" = "yes" ]; then
  URL="https://$DOMAIN"
else
  URL="http://$DOMAIN"
fi

printf '\n%s%s%s\n\n' "$GREEN$BOLD" "$(msg installed)" "$RESET"
info "$(msg open_url "${BOLD}$URL${RESET}")"
info "$(msg first_admin)"
echo
label_files="$(msg files)"; label_log="$(msg log)"; label_update="$(msg update)"
done_width=0
for label in "$label_files" "$label_log" "$label_update"; do
  [ "$(text_width "$label")" -gt "$done_width" ] && done_width="$(text_width "$label")"
done
done_line() { printf '    %s%s  %s\n' "$1" "$(printf '%*s' $((done_width - $(text_width "$1"))) '')" "$2"; }
done_line "$label_files" "$INSTALL_DIR"
if [ "$METHOD" = "docker" ]; then
  done_line "$label_log" "docker logs -f Guiderr"
else
  done_line "$label_log" "journalctl -u guiderr -f"
fi
done_line "$label_update" "$(msg update_how "curl -fsSL $RAW_URL/install.sh | sudo bash -s -- --update")"
[ "$HTTPS" = "failed" ] && warn "$(msg https_not_set)"
echo
