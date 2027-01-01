# Guiderr documentation

Everything about installing, configuring and running Guiderr. For a short overview, see the [README](../README.md).

**Guiderr** is a self-hosted TV and movie guide and request portal for **Plex**, **Jellyfin** or **Emby**, and **Sonarr** and **Radarr**, with metadata and localized titles from **TMDB**. It runs in a single Docker container, or directly with Node.js.

The front page shows what is coming to your server over the next days: new episodes, premieres, season and series finales, and digital movie releases. **Upcoming movies** lists movies waiting for a digital release. Under **Add a wish**, users browse popular titles that are not on the server yet and can request them. The administrator approves a wish and it goes straight into Sonarr or Radarr.

The Docker image is built automatically and published to the GitHub Container Registry: **`ghcr.io/emigrante/guiderr`** (`amd64`/x64 and `arm64`).

---

## Contents

- [Features](#features)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Installation](#installation)
  - [Install script (Linux)](#install-script-linux)
  - [Docker Compose (recommended)](#docker-compose-recommended)
  - [Next to Plex and the \*arrs in an existing `docker-compose.yml`](#next-to-plex-and-the-arrs-in-an-existing-docker-composeyml)
  - [Docker CLI](#docker-cli)
  - [Portainer, Unraid or Synology](#portainer-unraid-or-synology)
  - [Raspberry Pi](#raspberry-pi)
  - [Windows (installer)](#windows-installer)
  - [Windows (Docker Desktop)](#windows-docker-desktop)
  - [Build the image yourself](#build-the-image-yourself)
  - [Without Docker (Node.js)](#without-docker-nodejs)
- [Environment variables](#environment-variables)
- [Storage and data](#storage-and-data)
- [First-time setup](#first-time-setup)
  - [Links to the media server](#links-to-the-media-server)
  - [Administrators](#administrators)
  - [User names](#user-names)
- [Moving from Seerr](#moving-from-seerr)
  - [Repair seasons in Sonarr](#repair-seasons-in-sonarr)
- [Regretted wishes](#regretted-wishes)
- [E-mail notifications](#e-mail-notifications)
- [Webhooks and push notifications](#webhooks-and-push-notifications)
- [Reverse proxy and HTTPS](#reverse-proxy-and-https)
- [Updating, backup and restore](#updating-backup-and-restore)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [Versions and releases](#versions-and-releases)
- [Acknowledgements](#acknowledgements)
- [License](#license)

---

## Features

**For users**
- **TV and movie guide on the front page:** New episodes and digital movie releases from Sonarr and Radarr, grouped by day. The guide opens on today; scroll up to see the last two days. How many days ahead it shows is set in the admin panel. Cinema and Blu-ray/DVD dates are left out, since the server downloads digital releases. Every episode and movie is marked with:
  - **Green** with the date and time it arrived on the server, **red** when it is missing or not out yet
  - **Series premiere** and **Season premiere** (with their own filters)
  - **Season finale**, **Series finale** and **Mid-season finale** when known
  - **4K** when the title is on a 4K server, or has a 4K quality profile on a server used for both HD and 4K
- **Open in Plex, Jellyfin or Emby:** *Available* is a link to the title's own page on the media server, in the guide, under **My wishes** and **User wishes**, and in the window of a title or wish. See [Links to the media server](#links-to-the-media-server).
- **Upcoming movies:** Movies in Radarr that will be downloaded once they come out digitally but have no digital release date yet. The cinema date is shown when known. The page also lists movies with a digital date beyond the guide period, and movies that are out digitally but not downloaded yet.
- **Add a wish:** Movies and series that are *not* on the server, filtered by **All**, **Movies** or **Series**, with filters that can be combined:
  - **Top list:** *Trending* (this week), *Most popular*, *Top rated*, *In cinemas now* and *Box office hits* (highest box office takings the last twelve months) for movies, and *On TV now* (new episodes the coming week) for series.
  - **Streaming service:** only titles on Netflix, HBO Max, Disney+, Prime Video, Viaplay, Apple TV, SkyShowtime and others, including national services such as NRK TV, TV 2 Play, SVT Play, DRTV and Yle Areena. The services shown are those available in the country that matches the chosen language.
  - **Genre:** action, adventure, comedy, drama, crime, thriller, horror, science fiction, fantasy, mystery, romance, family and kids, animation, anime, documentary, reality, history, war, western, music, talk shows and soaps. Genres that only exist for movies or for series are shown only when they fit.
  - **Theme:** **Nordic** (titles made in the languages of the region: Norwegian, Swedish and Danish for Norwegian, Swedish and Danish users; Finnish and Swedish, shown as *Suomi ja Ruotsi*, for Finnish users; all four in the other languages) and seasonal themes (Christmas, Easter, Halloween, Valentine's Day, summer).
  - **Most watched** and **Most downloaded** *(with Trakt)*: what Trakt users watched, and added to their collections, the most this week. Shown when the administrator has added a Trakt Client ID. They can be combined with genre and Nordic.

  The lists are adapted to the country that matches the chosen language. Titles made there are mixed in, and for the Nordic countries also those of the neighbours, together with what is popular on the country's streaming services. English and American titles are shown as before, while titles in other languages are shown only when they have many votes on TMDB. *Box office hits* shows films that have been in cinemas in the country. *Nordic* and searches are not affected, and seasonal themes also keep less known European titles.

  **Include Asian titles** or **Exclude Asian titles** must be chosen before the lists are shown. The choice is remembered in the browser and can be changed at any time. *Exclude* leaves out the titles that are popular mostly in Asia, but keeps those with many votes on TMDB, such as *Parasite* and *Squid Game*. The genre *Anime*, the service Crunchyroll, *In cinemas now* and searches show everything whatever the choice.

  Tap a genre, service or theme again to turn it off. You can also search for specific titles, or paste a link from IMDb (`https://www.imdb.com/title/tt0903747/`) or just the id (`tt0903747`) to find exactly that title. A link to an episode finds its series. As everywhere under **Add a wish**, titles that are already on the server are not shown. With Trakt set up, searches with few hits on TMDB are filled in with Trakt's. The posters show the rating from TMDB, and with OMDb set up also the one from IMDb. A title's page has a link to it on IMDb, with the IMDb rating when OMDb is set up.
- **Wishes with season choice and 4K:** Users pick seasons and, if allowed, 4K. Seasons already on the server or already wished for are shown but cannot be picked again.
- **Regret a wish:** A wish you got (approved, downloading or available) can be regretted under **My wishes**, with an optional reason. The administrator decides whether it is deleted from the server, and you get the answer by e-mail and in the app. See [Regretted wishes](#regretted-wishes).
- **13 languages:** English (UK and US), Danish, German, Spanish, French, Italian, Dutch, Norwegian, Polish, Portuguese (Brazil), Finnish and Swedish. Each user can pick their own language; the administrator sets the system language. English (UK) and English (US) have the same texts but British or American dates, cinema release dates and streaming services. Titles come from TMDB in this order:
  1. The official title in the chosen language, e.g. *Full House* → *«Under samme tak»* in Norwegian.
  2. The original title when the title was made in that language. For Norwegian, Swedish and Danish this also covers original titles in the other Scandinavian languages.
  3. English.

**For the administrator**
- **Wishes go straight to Sonarr/Radarr:** The administrator approves under **User wishes**, which shows the other users' wishes with a badge counting those waiting. The administrator's own wishes stay under **My wishes**. Click a wish to open it: the poster, overview, genres, runtime, rating and who wished for it and when. For series every season is listed as *Wished*, *Not wished*, *On server* or *In another wish*, and you can tick seasons that were not wished for or leave some out before approving. You choose the folder (with free space per folder), quality profile and tags, and the title is added to Sonarr or Radarr (regular or 4K) and a search is started. A title that is already in Sonarr/Radarr keeps its folder; the dialog shows its current quality profile, and picking another one changes it. For series, the chosen seasons and their episodes are monitored in Sonarr. Once Sonarr has fetched the episodes of a new series, Guiderr checks that the wished seasons are still monitored, and fixes it and searches again if Sonarr has turned them off. When you decline, you can write a reason (optional), which the user sees on the wish, in a notification and in the e-mail. When a user regrets a wish, it waits for you under **User wishes**, and you choose to delete or keep it ([Regretted wishes](#regretted-wishes)). Users can click their own wishes to see the same information. The status changes to *Available* by itself when the file has been downloaded.
- **Import from Seerr:** Bring users and their earlier requests over from Overseerr, Jellyseerr or Seerr, so everyone can see what they have wished for. Import everyone or pick single users. See [Moving from Seerr](#moving-from-seerr).
- **What's new:** After an update, the administrator sees a short summary of the news the first time they sign in.
- **New versions:** Guiderr checks for new versions and tells the administrator with a notification and a banner. Installs without Docker update themselves with one click under **Admin → Updates**; Docker installs are shown how to update the container. See [Updating](#updating).
- **Quotas and permissions:** Movie and series quota per user, per day, week, month or year, or unlimited. Declined wishes do not count. Choose what each user may wish for (TV series, TV series 4K, movies, movies 4K) and what new users get by default.
- **More administrators:** Tick **Guiderr administrator** on a user under **Admin → Plex Users** (**Jellyfin Users**, **Emby Users**). See [Administrators](#administrators).
- **Separate 4K servers:** Sonarr 4K and Radarr 4K next to the regular ones, or one Sonarr/Radarr for both.
- **E-mail notifications:** Through Gmail or your own SMTP server. The administrator is told about new wishes; the person who wished is told when it is approved, declined or available, including when the next episode airs. Templates are editable with macros, including `<logo>` and `<cover>` (the title's poster).
- **Connection test before saving:** "Test connection" and "Load profiles" use what is typed in the form, before anything is saved.
- **Your own logo, favicon and colours:** The colour palette is taken from your logo automatically. The logo is shown on the sign-in page and as a faint watermark on every page. You can also upload a favicon and a separate logo for e-mails. Until you upload your own, the Guiderr logo is used.
- **Plex, Jellyfin or Emby:** One media server per installation, chosen by the first administrator. Users sign in with their own account on it: Plex through plex.tv (PIN OAuth), Jellyfin and Emby with username and password, and Jellyfin also with **Quick Connect**. The first account to sign in on a new installation becomes the administrator.
- **Webhooks and push notifications:** Events from Sonarr, Radarr and the media server. In-app notifications and push through **ntfy / UnifiedPush**.
- **Secure storage:** API keys, passwords and media server tokens (such as the `X-Plex-Token`) are encrypted with **AES-256-GCM**. Plex posters go through an internal proxy, so the token never reaches the browser.

---

## Requirements

**Always:**
- A media server: **Plex Media Server** (with a Plex account), **Jellyfin** (10.8 or newer) or **Emby**. For Jellyfin and Emby, the first administrator needs an administrator account on the server.
- **Sonarr** (series) and/or **Radarr** (movies). The guide is built from their calendars, and approved wishes are added there. Sonarr v4 is recommended because it marks season and series finales; with Sonarr v3 that information comes from TMDB instead.
- A free **TMDB API key** from [themoviedb.org](https://www.themoviedb.org/settings/api). It is needed for **Add a wish**, localized titles and the seasonal lists.

**For Docker:**
- Docker Engine and Docker Compose v2 (`docker --version`, `docker compose version`).
- The image is built for `amd64`/x64 (regular PCs, servers and x64 NAS devices) and `arm64` (64-bit ARM, such as [Raspberry Pi](#raspberry-pi)). 32-bit ARM is not supported.

**Without Docker:**
- **Node.js 22.18 or newer** and `npm`. The server runs TypeScript directly (`node server.ts`), which older Node versions cannot do.

**Optional:**
- **Sonarr 4K** and **Radarr 4K** if you keep separate servers for 4K content.
- **Gmail** or another SMTP server for e-mail notifications.
- **ntfy** (self-hosted or `https://ntfy.sh`) for push notifications to your phone.
- A free **Trakt Client ID** for the *Most watched* and *Most downloaded* lists, and to fill in where TMDB falls short (searches with few hits, and series without the TVDB id Sonarr needs).
- A free **OMDb API key** to show IMDb ratings on the posters under **Add a wish** and when a title is opened.

---

## Quick start

On Linux, the install script does everything:

```bash
curl -fsSL https://raw.githubusercontent.com/Emigrante/guiderr/main/install.sh | sudo bash
```

Or by hand with Docker Compose:

```bash
mkdir -p ~/guiderr/data && cd ~/guiderr
sudo chown 1000:1000 data
curl -fsSLO https://raw.githubusercontent.com/Emigrante/guiderr/main/docker-compose.yml
docker compose up -d
```

Open `http://<server-ip>:3000` and continue with [First-time setup](#first-time-setup).

---

## Installation

### Install script (Linux)

```bash
curl -fsSL https://raw.githubusercontent.com/Emigrante/guiderr/main/install.sh | sudo bash
```

To read the script before running it:

```bash
curl -fsSLO https://raw.githubusercontent.com/Emigrante/guiderr/main/install.sh
less install.sh
sudo bash install.sh
```

The script asks a few questions, with a suggested answer in brackets; press Enter to accept it.

First it asks for the **language**. It suggests the server's own language (from `LANG`), or English when that is not one of Guiderr's languages. The script then speaks that language, and Guiderr starts with it as the system language, so the first visit is in that language too. The administrator can change it later under **Admin → Settings**.

1. **Linux distribution.** The script reads `/etc/os-release` and shows what it found. If that is wrong, or the distribution is unknown, pick the family yourself:

   | Choice | Covers | Packages with |
   | --- | --- | --- |
   | Debian | Debian, Ubuntu, Linux Mint, Pop!_OS, Raspberry Pi OS and other Debian-based systems | `apt` |
   | Fedora | Fedora | `dnf` |
   | RHEL | Red Hat Enterprise Linux, Rocky Linux, AlmaLinux, CentOS Stream | `dnf` |
   | Arch | Arch Linux, Manjaro, EndeavourOS | `pacman` |
   | openSUSE | openSUSE Leap, openSUSE Tumbleweed, SLES | `zypper` |
   | Alpine | Alpine Linux | `apk` |

2. **Docker or Node.js.**
   - **Docker** (recommended) uses the ready-made image `ghcr.io/emigrante/guiderr:latest`. Docker and Docker Compose are installed from Docker's own repository when they are missing (from the distribution on Arch, openSUSE and Alpine). Guiderr ends up in `/opt/guiderr` with `docker-compose.yml`, `.env` and the `data` folder.
   - **Node.js** builds Guiderr from source in `/opt/guiderr` and runs it as the `systemd` service `guiderr` under its own user. If the server has no Node.js 22.18 or newer, Node.js 24 is downloaded from nodejs.org (checksum verified) to `/usr/local/lib/guiderr-node`, without touching any other Node.js on the system.
   - Both work on x86_64 and 64-bit ARM, such as a [Raspberry Pi](#raspberry-pi). On Alpine the script uses Docker, since the Node.js install needs `systemd`.
3. **Port and time zone.** Port `3000` and the server's own time zone are suggested.
4. **Web server.** A web server in front of Guiderr gives it a domain name and HTTPS. Without one, Guiderr is opened on `http://<server-ip>:3000`, which is fine at home. A web server that is already installed is suggested.

   | Choice | Configuration the script writes | HTTPS |
   | --- | --- | --- |
   | None | | |
   | Nginx | `sites-available/guiderr.conf` (Debian), `http.d/guiderr.conf` (Alpine) or `conf.d/guiderr.conf` in `/etc/nginx` | Certbot |
   | Apache | `/etc/apache2/sites-available` (Debian), `/etc/httpd/conf.d` (Fedora, RHEL), `/etc/httpd/conf/extra` (Arch), `/etc/apache2/vhosts.d` (openSUSE) or `/etc/apache2/conf.d` (Alpine) | Certbot |
   | Caddy | `/etc/caddy/guiderr.caddy`, imported from `/etc/caddy/Caddyfile` | Automatic |

   With a web server the script asks for the **domain name** (e.g. `media.example.com`) and whether to set up **HTTPS**. For Nginx and Apache it also asks for an e-mail address for Let's Encrypt. HTTPS needs the domain to point at the server and ports 80 and 443 to be open from the internet. If the certificate fails, Guiderr still works over HTTP and the script tells you which `certbot` command to run later.

   Guiderr then only listens on `127.0.0.1`, so it is reached through the web server alone. The script also turns on the modules Apache needs, allows the web server to connect to Guiderr when SELinux is on (Fedora, RHEL) and opens ports 80 and 443 in `firewalld` or `ufw` if one of them is active. Files the script replaces are kept as `*.guiderr-backup`.

At the end the script shows the address to open. Continue with [First-time setup](#first-time-setup).

**Updating:** With Node.js, click **Update** under **Admin → Updates** when Guiderr says a new version is out. You can also run the script again; it finds the installation and offers to update it. It asks for the language as well, suggesting the one the installation already has, and saves the choice in `.env` (Docker) or the `guiderr` service (Node.js). A `docker-compose.yml` from before version 1.9 gets the `GUIDERR_LANGUAGE` line added. The system language already chosen under **Admin → Settings** is kept. Without questions (the language is then left as it is):

```bash
curl -fsSL https://raw.githubusercontent.com/Emigrante/guiderr/main/install.sh | sudo bash -s -- --update
```

**Without questions:** Give the answers as options and add `--yes`:

```bash
curl -fsSL https://raw.githubusercontent.com/Emigrante/guiderr/main/install.sh | sudo bash -s -- \
  --yes --webserver nginx --domain media.example.com --email you@example.com
```

| Option | Meaning |
| --- | --- |
| `--lang CODE` | Language for the script and Guiderr: `en` (UK), `en-US`, `da`, `de`, `es`, `fr`, `it`, `nl`, `no`, `pl`, `pt` (Brazil), `fi` or `sv`. With `--yes` and no `--lang`, the server's language is used |
| `--method docker\|node` | Docker (default) or Node.js |
| `--distro NAME` | Skip detection: `debian`, `fedora`, `rhel`, `arch`, `suse` or `alpine` |
| `--webserver NAME` | `none`, `nginx`, `apache` or `caddy` |
| `--domain NAME` | Domain name for the web server |
| `--email ADDRESS` | E-mail for Let's Encrypt (Nginx and Apache) |
| `--no-https` | No HTTPS |
| `--port PORT` | Port for Guiderr (default `3000`) |
| `--dir PATH` | Install folder (default `/opt/guiderr`) |
| `--timezone ZONE` | Time zone, e.g. `Europe/Oslo` |
| `--update` | Only update an existing installation |
| `--yes` | Ask nothing; use the options given and the defaults |
| `--dry-run` | Show what would be done, without changing anything |

> **Alpine** has neither `bash` nor `curl` by default. Run `apk add bash curl` first, and run the script as `root` (Alpine has no `sudo` by default): `curl -fsSL https://raw.githubusercontent.com/Emigrante/guiderr/main/install.sh | bash`.

### Docker Compose (recommended)

No cloning and no building: Docker pulls the ready-made image from `ghcr.io`.

1. **Create a folder with a data folder owned by the right user.** The container runs as the user `node` (UID `1000`). If Docker creates the folder itself, it is owned by `root` and Guiderr cannot save anything.
   ```bash
   mkdir -p ~/guiderr/data && cd ~/guiderr
   sudo chown 1000:1000 data
   ```
2. **Create `docker-compose.yml`:**
   ```yaml
   services:
     guiderr:
       image: ghcr.io/emigrante/guiderr:latest
       container_name: Guiderr
       restart: unless-stopped
       ports:
         - "3000:3000"
       environment:
         NODE_ENV: production
         TZ: Europe/London   # your time zone
       volumes:
         - ./data:/app/data
       healthcheck:
         test: ["CMD-SHELL", "wget -qO- http://127.0.0.1:3000/api/health || exit 1"]
         interval: 30s
         timeout: 5s
         retries: 3
   ```
   *(The repository has a matching `docker-compose.yml` that also reads the port and time zone from `.env`.)*
3. **Start the container:**
   ```bash
   docker compose up -d
   ```
4. **Check that it is running and healthy:**
   ```bash
   docker ps --filter name=Guiderr
   docker logs -f Guiderr
   ```
   After about 30 seconds `STATUS` should show `Up ... (healthy)`, and the log `Guiderr <version> (<commit>) listening on http://0.0.0.0:3000`.
5. **Open the portal** at `http://<server-ip>:3000` and continue with [First-time setup](#first-time-setup).

Always use `ghcr.io/emigrante/guiderr:latest`. It is the newest release, and `docker compose pull` keeps it current. See [Updating](#updating).

---

### Next to Plex and the \*arrs in an existing `docker-compose.yml`

Use this when Plex, Sonarr and Radarr already run from one `docker-compose.yml`. The containers can then reach each other by name.

1. **Create the data folder** next to your `docker-compose.yml`:
   ```bash
   mkdir -p guiderr-data && sudo chown 1000:1000 guiderr-data
   ```
2. **Add `guiderr` under `services:`**, on the same network as the other services (here `media_net`):
   ```yaml
   services:
     # ... plex, sonarr, radarr ...

     guiderr:
       image: ghcr.io/emigrante/guiderr:latest
       container_name: Guiderr
       restart: unless-stopped
       ports:
         - "3000:3000"
       environment:
         NODE_ENV: production
         TZ: Europe/London
       volumes:
         - ./guiderr-data:/app/data
       networks:
         - media_net
       healthcheck:
         test: ["CMD-SHELL", "wget -qO- http://127.0.0.1:3000/api/health || exit 1"]
         interval: 30s
         timeout: 5s
         retries: 3

   networks:
     media_net:
       driver: bridge
   ```
   > `plex`, `sonarr` and `radarr` also need `networks: [media_net]`. If the network already exists, use `external: true` instead of `driver: bridge`.
3. **Start only Guiderr:**
   ```bash
   docker compose up -d guiderr
   ```
4. **Use the internal addresses** in the admin panel:

   | Service | Address |
   | --- | --- |
   | Plex | `http://plex:32400` |
   | Jellyfin | `http://jellyfin:8096` |
   | Emby | `http://emby:8096` |
   | Sonarr | `http://sonarr:8989` |
   | Radarr | `http://radarr:7878` |

   The names must match the service names in your `docker-compose.yml`.

---

### Docker CLI

```bash
mkdir -p ~/guiderr/data && sudo chown 1000:1000 ~/guiderr/data

docker run -d \
  --name Guiderr \
  --restart unless-stopped \
  -p 3000:3000 \
  -e TZ=Europe/London \
  -v ~/guiderr/data:/app/data \
  ghcr.io/emigrante/guiderr:latest
```

Add `--network media_net` if Plex and the \*arrs run on their own Docker network. Follow the log with `docker logs -f Guiderr`.

---

### Portainer, Unraid or Synology

1. **Create a data folder** owned by UID 1000, e.g. `/volume1/docker/guiderr/data` (Synology) or `/mnt/user/appdata/guiderr` (Unraid):
   ```bash
   sudo chown 1000:1000 /volume1/docker/guiderr/data
   ```
2. **Create a new stack/project** (Portainer: *Stacks → Add stack → Web editor*; Synology: *Container Manager → Project → Create*) and paste the YAML from [Docker Compose](#docker-compose-recommended). Change `./data` under `volumes` to the folder from step 1.
3. **Deploy** and open `http://<nas-ip>:3000`.

To update in Portainer, open the stack and choose *Update the stack* with *Re-pull image* switched on.

---

### Raspberry Pi

Guiderr runs on Raspberry Pi 3, 4, 5 and Zero 2 W with a **64-bit** system, such as Raspberry Pi OS (64-bit), from version 2.3.5. Check with `getconf LONG_BIT`, which must answer `64`. A 32-bit system must be replaced with a 64-bit one: choose *Raspberry Pi OS (64-bit)* in Raspberry Pi Imager. Raspberry Pi 1, 2 and the first Zero are not supported.

Install it with the [install script](#install-script-linux), or with [Docker Compose](#docker-compose) as on any other Linux server:

```bash
curl -fsSL https://raw.githubusercontent.com/Emigrante/guiderr/main/install.sh | sudo bash
```

Choose Docker on a Pi with 1 GB of memory or less: it downloads a finished image, while the Node.js install builds Guiderr on the Pi. An installation made with Node.js before 2.3.5 goes on as it is, and is updated in the same way.

---

### Windows (installer)

Guiderr can be installed on 64-bit Windows 10, 11 and Windows Server 2016 or newer (with desktop) without Docker. The installer is tested on Windows Server 2022 and 2025. It runs in the background as a Windows service, starts with the PC before anyone signs in, and is started again if it stops unexpectedly. Node.js is included.

1. **Download** `Guiderr-Setup-x.y.z.exe` from the [newest release](https://github.com/Emigrante/guiderr/releases/latest) and run it. The installer is not signed, so Windows may warn about an unknown publisher: choose *More info → Run anyway*.
2. **Choose a port** (3000 unless something else uses it), and whether other devices on private networks may open Guiderr. The language of the installer becomes the system language.
3. **Open** `http://localhost:3000` and continue with [First-time setup](#first-time-setup). Other devices use the PC's address, such as `http://192.168.1.20:3000`. The installer opens the firewall for private and domain networks only. If Windows treats the network as public, which is common on servers, other devices cannot open Guiderr until the network is set to private.

Sonarr, Radarr and the media server on the same PC are reached at `http://localhost:<port>`.

| What | Where |
| --- | --- |
| Data | `C:\ProgramData\Guiderr\data` |
| Settings | `C:\ProgramData\Guiderr\guiderr.env`, with the [environment variables](#environment-variables), one `NAME=value` per line |
| Logs | `C:\ProgramData\Guiderr\logs` |
| Program | `C:\Program Files\Guiderr` |

The service is called **Guiderr** in *Services*. Restart it after changing the settings: `Restart-Service Guiderr` in PowerShell as administrator. It runs as an account of its own without other rights on the PC, and only that account and administrators can open the data folder. The time zone is the one of the PC.

**Updating:** Guiderr tells the administrator about new versions. Download the new installer and run it; data, port and settings are kept.

**Backup** in PowerShell as administrator:
```powershell
Stop-Service Guiderr
Compress-Archive -Path C:\ProgramData\Guiderr\data -DestinationPath "$HOME\guiderr-backup-$(Get-Date -Format yyyy-MM-dd).zip"
Start-Service Guiderr
```

**Uninstalling:** *Settings → Apps → Guiderr*. You are asked whether to delete the data too; it is kept unless you say yes.

**Unattended:** `Guiderr-Setup-x.y.z.exe /VERYSILENT /PORT=3000`

To build the installer yourself, install [Inno Setup](https://jrsoftware.org/isinfo.php) and run `powershell -ExecutionPolicy Bypass -File windows\build.ps1`.

---

### Windows (Docker Desktop)

Guiderr runs on Windows 10 and 11 with [Docker Desktop](https://www.docker.com/products/docker-desktop/). Docker Desktop runs Linux containers through WSL 2, so it uses the same image as on Linux. The [install script](#install-script-linux) is for Linux only and is not needed here.

1. **Install Docker Desktop** and keep the default *Use WSL 2* setting. Docker Desktop installs WSL 2 itself if needed; virtualisation must be turned on in the BIOS/UEFI, which it is on most PCs. Start Docker Desktop and wait until it says *Engine running*.
2. **Create a folder and get `docker-compose.yml`** in PowerShell:
   ```powershell
   mkdir C:\Guiderr\data
   cd C:\Guiderr
   curl.exe -fsSLO https://raw.githubusercontent.com/Emigrante/guiderr/main/docker-compose.yml
   ```
   Unlike on Linux, the `data` folder needs no `chown`: Docker Desktop lets the container write to folders on the Windows disk.
3. **Choose port, time zone and language** *(optional)* in a file `C:\Guiderr\.env`, next to `docker-compose.yml`:
   ```ini
   PORT=3000
   TZ=Europe/London
   GUIDERR_LANGUAGE=en
   ```
   `TZ` takes the Linux name of the time zone (`Europe/Oslo`, `America/New_York` …), not the Windows name. Without `.env` the port is 3000 and the time zone `Europe/Oslo`.
4. **Start Guiderr:**
   ```powershell
   docker compose up -d
   docker logs -f Guiderr   # Ctrl+C to stop following the log
   ```
5. **Open** `http://localhost:3000` on the PC, and continue with [First-time setup](#first-time-setup). Other devices use the PC's LAN address, such as `http://192.168.1.20:3000` (`ipconfig` shows it). If they cannot connect, allow *Docker Desktop Backend* through Windows Defender Firewall for private networks, or add a rule for the port:
   ```powershell
   # PowerShell as administrator
   New-NetFirewallRule -DisplayName "Guiderr" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
   ```

**Services on the same PC.** Inside the container, `localhost` is the container itself. Sonarr, Radarr, Plex, Jellyfin or Emby installed directly on Windows are reached at `http://host.docker.internal:<port>`, for example `http://host.docker.internal:8989` for Sonarr or `http://host.docker.internal:8096` for Jellyfin, or at the PC's LAN address. For Sonarr and Radarr Guiderr tries `host.docker.internal` by itself; for Jellyfin and Emby, enter the address at the first sign-in. If they run in Docker Desktop too, put them on the same Docker network as Guiderr and use the container names ([see above](#next-to-plex-and-the-arrs-in-an-existing-docker-composeyml)).

**Starting with Windows.** The container has `restart: unless-stopped`, so it starts again whenever Docker Desktop starts. Turn on *Settings → General → Start Docker Desktop when you sign in to your computer*. Docker Desktop starts when someone signs in to Windows, so Guiderr is not running on a PC that is switched on but not signed in.

**Updating** works as on Linux ([Updating](#updating)), in PowerShell in `C:\Guiderr`:
```powershell
docker compose pull
docker compose up -d
```

**Backup** in PowerShell:
```powershell
cd C:\Guiderr
docker compose stop
Compress-Archive -Path data -DestinationPath "guiderr-backup-$(Get-Date -Format yyyy-MM-dd).zip"
docker compose start
```
To restore, stop the container, unpack the archive so that `C:\Guiderr\data` contains `store.json` and `.instance-secret`, and start it again.

**Notes:**
- The image is built for x64 (`amd64`), as almost all Windows PCs are, and for 64-bit ARM (`arm64`), such as Snapdragon laptops.
- Guiderr also runs on Windows without Docker, with Node.js: see [Without Docker (Node.js)](#without-docker-nodejs). It then runs only while the PowerShell window is open. To run it as a service, use the [installer](#windows-installer).

---

### Build the image yourself

For when you want to change the code or not use ghcr.io.

```bash
git clone https://github.com/Emigrante/guiderr.git
cd guiderr
mkdir -p data && sudo chown 1000:1000 data
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

`docker-compose.build.yml` swaps the ghcr.io image for one built locally (`guiderr:local`). The first build takes a few minutes. Update with `git pull` and the same command.

---

### Without Docker (Node.js)

1. **Check the Node version** (22.18 or newer): `node -v`
2. **Clone, install and build:**
   ```bash
   git clone https://github.com/Emigrante/guiderr.git
   cd guiderr
   npm ci
   npm run build
   ```
3. **Start the server in production mode:**

   Linux / macOS:
   ```bash
   NODE_ENV=production PORT=3000 TZ=Europe/London npm start
   ```
   Windows (PowerShell):
   ```powershell
   $env:NODE_ENV = "production"; $env:PORT = "3000"; npm start
   ```
   Settings can also go in a `.env` file in the project folder (`cp .env.example .env`); it is read automatically.

   > `NODE_ENV=production` matters. Without it the server starts with demo data and demo users instead of an empty installation.

4. *(Optional, Linux)* **Run it as a `systemd` service.** Create `/etc/systemd/system/guiderr.service`:
   ```ini
   [Unit]
   Description=Guiderr
   After=network-online.target
   Wants=network-online.target

   [Service]
   Type=simple
   User=guiderr
   WorkingDirectory=/opt/guiderr
   Environment=NODE_ENV=production
   Environment=PORT=3000
   Environment=TZ=Europe/London
   ExecStart=/usr/bin/npm start
   Restart=always
   RestartSec=5

   [Install]
   WantedBy=multi-user.target
   ```
   ```bash
   sudo useradd --system --home /opt/guiderr guiderr
   sudo chown -R guiderr:guiderr /opt/guiderr
   sudo systemctl daemon-reload
   sudo systemctl enable --now guiderr
   sudo journalctl -u guiderr -f
   ```

---

## Environment variables

All are optional. With Docker Compose, put them in a `.env` file next to `docker-compose.yml` (see `.env.example`).

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | With Compose: the port on the host. Without Docker: the port the server listens on. |
| `HOST` | `0.0.0.0` | Without Docker: the address the server listens on. `127.0.0.1` keeps it reachable only from the server itself, e.g. behind a reverse proxy. |
| `TZ` | `Europe/Oslo` | Time zone for the guide, logs, e-mails and dates. Set it to yours. |
| `GUIDERR_LANGUAGE` | `en` | System language of a new installation: `en` (English, UK), `en-US`, `da`, `de`, `es`, `fr`, `it`, `nl`, `no`, `pl`, `pt` (Brazilian Portuguese), `fi` or `sv`. The install script sets it. Once the administrator has saved a language under **Admin → Settings**, that one is used. |
| `NODE_ENV` | `production` in Docker | Must be `production` in normal use. Without it a new installation starts with demo data. |
| `SESSION_SECRET` | *(generated)* | Encryption key for stored API keys and passwords. When empty, a random key is created in `data/.instance-secret`. **If you change it later, stored keys can no longer be read.** |
| `PLEX_CLIENT_ID` | *(generated)* | Plex only: unique `X-Plex-Client-Identifier` for the installation. Generated as a UUID when empty. |
| `DEMO_SEED` | `false` | `true` gives demo data in production mode too. Only applies to the very first start, when `data/store.json` does not exist. |
| `GUIDERR_DATA_DIR` | `data` in the install folder | The data folder. The Windows installer sets it. |
| `GUIDERR_UPDATE_CHECK` | `true` | `false` stops the check for new versions, so Guiderr never contacts GitHub. |
| `GUIDERR_SELF_UPDATE` | `true` | `false` removes the update button from installs without Docker; the administrator is still told about new versions. |

---

## Storage and data

All state lives in the data folder: `/app/data` in the container, mounted to `./data` on the host. With the Windows installer it is `C:\ProgramData\Guiderr\data`.

| File | Contents |
| --- | --- |
| `store.json` | Users, wishes, quotas, encrypted API keys and passwords, e-mail templates, logos, colour palette and settings. |
| `.instance-secret` | The generated encryption key. **Always back it up together with `store.json`.** Without it, stored keys cannot be decrypted. |

Data from older versions is upgraded automatically at start-up.

---

## First-time setup

1. **Open the portal** at `http://<server-ip>:3000` (or your domain). A new installation uses the language chosen in the install script (set with `GUIDERR_LANGUAGE`, English when it is not set). You can pick another language in the drop-down on the front page; it becomes the system language when the administrator account is created.
2. **Sign in and choose your media server.** Click **Sign in** and choose **Plex**, **Jellyfin** or **Emby**. This is chosen once: everyone signs in with their account on that server afterwards. The **first** account to sign in becomes the administrator, with unlimited quota and full access.
   - **Plex:** click **Sign in with Plex** and approve in the window that opens.
   - **Jellyfin or Emby:** enter the server's address as Guiderr reaches it (e.g. `http://192.168.1.10:8096` or `http://jellyfin:8096`) and the username and password of an **administrator** on the server. Guiderr keeps that sign-in as its connection to the server. On Jellyfin you can use **Quick Connect** instead of the password, if it is turned on in the Jellyfin dashboard.
3. **Check the media server.** Go to **Admin → Integrations**.
   - **Plex:** under *Plex Media Server* you see the servers on your account. Pick an address (`[Local LAN]`, `[Remote]` or `[Relay]`) and click **Use this one**, or enter the URL (e.g. `http://plex:32400`) and `X-Plex-Token` yourself.
   - **Jellyfin or Emby:** the address and connection are already there; click **Test connection**. You can paste an API key (Jellyfin: *Dashboard → API Keys*; Emby: *Settings → API Keys*) to use instead of the administrator's sign-in. If users open the server on another address than Guiderr does, enter it under *Address for users*; see [Links to the media server](#links-to-the-media-server).
4. **Add your TMDB key.** Create a free account at [themoviedb.org](https://www.themoviedb.org/signup) and get a key under *Settings → API*. Both the short *API Key* and the long *API Read Access Token* work. Paste it under **TMDB**, click **Test connection** and tick **Enabled**.
5. **Connect Sonarr and Radarr.** Enter the URL and API key (*Settings → General → Security → API Key*), click **Test connection** and **Load profiles**, and choose a quality profile and root folder (or leave them on *Automatic*). If you have separate 4K servers, add them under **Sonarr 4K** and **Radarr 4K** the same way. Click **Save configuration**.
   If one Sonarr or Radarr handles both HD and 4K, enter it in both places with exactly the same URL, and choose a 4K quality profile under **Sonarr 4K** / **Radarr 4K**. Guiderr then goes by each title's quality profile: it is 4K when the profile upgrades until a 2160p quality (or only allows 2160p). Approving a 4K wish for a title that is there in HD changes its profile to the 4K one, so the new files replace the HD ones. A series has one profile, so that applies to the whole series.
   Guiderr knows whether it runs in Docker. If the address does not reach Sonarr/Radarr from there, such as `localhost` inside a container or a container name on another Docker network, it tries the Docker host (such as `172.18.0.1`), `host.docker.internal` and the usual container names (`sonarr`, `sonarr4k`, `sonarr-4k` on port 8989, `radarr`, `radarr4k`, `radarr-4k` on port 7878); outside Docker, a container name is tried on `127.0.0.1`. Each address is checked with the API key, so only the right instance answers. The test result says where it was found, e.g. *Connected to Sonarr 4.0 (found at http://172.18.0.1:8989 …)*. You can put that address in the field to skip the search. An IP address or domain is used as typed.
6. **Choose language, clock, guide and defaults.** Under **Admin → Settings**, set the system language, 24- or 12-hour clock, how many days ahead the guide shows, and the default quota and permissions for new users. Quotas and permissions per user are changed under **Plex Users** (**Jellyfin Users**, **Emby Users**).
7. *(Optional)* **Add Trakt.** Sign in at [trakt.tv](https://trakt.tv), go to *Settings → Your API Apps → New Application*, give it a name and the Redirect URI `urn:ietf:wg:oauth:2.0:oob`, and save. Paste the **Client ID** under **Trakt** in **Admin → Integrations**, click **Test connection**, tick **Enabled** and save. *Most watched* and *Most downloaded* then show up under **Add a wish**, and Trakt fills in when a search finds little on TMDB or a series has no TVDB id there.
8. *(Optional)* **Add OMDb.** Get a free API key at [omdbapi.com](https://www.omdbapi.com/apikey.aspx); it comes by e-mail. Paste it under **OMDb** in **Admin → Integrations**, click **Test connection**, tick **Enabled** and save. The posters under **Add a wish** and the page of a title then show the IMDb rating next to the one from TMDB. A free key allows 1,000 lookups a day. Guiderr therefore saves the ratings in `data/imdb-ratings.json`: those on posters are renewed after a week, those of titles someone opens after a day, and posters use at most 800 lookups a day. When the limit is reached or OMDb does not answer, the rating is left out and everything else works as before. OMDb's content is licensed for non-commercial use ([CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)).
9. *(Optional)* **Set up e-mail.** See [E-mail notifications](#e-mail-notifications).
10. **Make it yours** under **Logo & Palette**: name, logo, watermark, favicon and e-mail logo.
11. **Invite users.** Everyone with an account on your media server can now open the same address and sign in with it. Users do not need the server address; only the first administrator gives it.

**How a wish works:** The user opens **Add a wish**, picks a title, seasons and 4K if wanted, and clicks **Send wish**. The administrator gets an e-mail (if set up), sees it under **User wishes** (the number on the menu item shows how many are waiting) and clicks **Approve** or **Decline**. When declining, a small window lets you write a reason; it is optional. The user sees the reason on the wish (*Reason: …*), gets an in-app notification about the decline (with the reason, if any) and, if e-mail is set up, gets it in the *Wish declined* e-mail. When approving, a dialog lets you choose the folder (with free space per folder and a warning when space is low), quality profile and any Sonarr/Radarr tags. The quality profile starts on the one you chose the last time (*last used*), remembered per administrator and for each Sonarr and Radarr, until the default in the admin panel is changed. If the title is already there, the chosen tags are added to the ones it has. The title is then added to Sonarr/Radarr and a search is started. If Sonarr/Radarr rejects it, the error is shown and the wish can be tried again. A 4K wish can also be approved in standard quality instead, when the regular Sonarr/Radarr is set up: choose **Standard instead** at the top of the dialog, and write why not 4K if you like (optional). Folder, quality profile and tags then come from the regular Sonarr/Radarr, and the title is added there. The wish becomes a wish in standard quality, still counted once in the quota, and shows *4K declined, approved in Standard* with the reason. The user gets an in-app notification and the *Standard instead of 4K* e-mail. If the title has already been wished for in standard quality, Guiderr says so and you decline the 4K wish instead. When the file has been downloaded, the status becomes **Available**, through a webhook or the automatic check every 10 minutes, and the user is notified.

### Links to the media server

*Available* opens the title on the media server in a new tab. Guiderr finds the title in the server's library by its TMDB or TVDB id, so only titles that are really there get a link; the others just show the status. A title that has just arrived gets its link once the media server has scanned it, at most about ten minutes later.

- **Plex:** the link goes to `app.plex.tv` and works wherever the user is signed in to Plex. Nothing needs to be set up.
- **Jellyfin and Emby:** the link goes to the server's own web page. Guiderr uses the server URL from **Admin → Integrations**. If that one only works from where Guiderr runs (`localhost`, or in Docker a container name such as `http://jellyfin:8096`), fill in **Address for users** with the address your users open the server on, such as `https://jellyfin.example.com` or `http://192.168.1.10:8096`. Until then there are no links.

If a title is in two libraries, such as one for HD and one for 4K, the link goes to the one the server lists first.

The *Wish available* e-mail has the same link (the macro `<media_link>`, `<medielenke>` in Norwegian). The media server may not have scanned the new file yet when Sonarr or Radarr has it, so Guiderr looks again a few times, a minute apart, and sends the e-mail without the link line if the title has still not turned up after about three minutes. A template you have changed yourself keeps its text; add the macro to it if you want the link.

### Administrators

Whoever set up Guiderr is always an administrator. They can make any other user one: tick **Guiderr administrator** on the user under **Admin → Plex Users** (**Jellyfin Users**, **Emby Users**). It applies right away, and is kept when the user signs in again. If they have Guiderr open, the **Admin** menu item appears within a minute.

- The user must have signed in to Guiderr once, or been imported from Seerr, to be in the list.
- They do **not** need to be an administrator on the media server, and the role gives them no extra rights there.
- A Guiderr administrator can do everything in Guiderr: decide on wishes, change integrations, settings and users, and install updates. They also get the notifications for administrators, by e-mail too when *Administrator recipients* is empty.
- Their own quota and what they may wish for stay as they are; change them on the same card.

### User names

Users have the name of their account on the media server. If it is changed there, Guiderr shows the new name the next time the user signs in to Guiderr, also on wishes they made before.

An administrator can show another name in Guiderr: fill in **Name in Guiderr** on the user under **Admin → Plex Users** (**Jellyfin Users**, **Emby Users**). This works for every user, also the one who set up Guiderr. The name is used in Guiderr and in e-mails, and no longer follows the media server; empty the field to go back. The user signs in as before, with their account on the media server.

---

## Moving from Seerr

If you used Overseerr, Jellyseerr or Seerr before, you can bring the users and their request history along:

1. In Seerr, copy the API key under **Settings → General**.
2. In Guiderr, open **Admin → Plex Users** (or **Jellyfin Users**, **Emby Users**) **→ Import from Seerr**, enter the Seerr address (for example `http://overseerr:5055`) and the API key, and click **Fetch users**.
3. Tick the users you want (or **Select all**) and click **Import selected**.

- Users are matched to existing Guiderr users by their account on the media server, then by user name or e-mail. Users that do not exist yet are created with the default quotas and permissions from the **Settings** tab, and can sign in right away.
- Requests keep their status (pending, approved, available, declined, failed), 4K, seasons and date. Imported requests do **not** count towards the quota.
- Approved requests that are not downloaded yet are looked up in Sonarr/Radarr, so Guiderr marks them *Available* when the file arrives.
- Only Seerr users with an account on this installation's media server are imported: Plex users on a Plex installation, Jellyfin users on a Jellyfin installation (Jellyseerr), Emby users on an Emby installation. Local Seerr users cannot sign in to Guiderr and are not imported.
- Running the import again only adds what is new. The Seerr address and API key are not saved.
- Use the address you open Seerr with, such as `http://192.168.1.10:5055`. A trailing `/api/v1` or page path is removed.
- Guiderr knows whether it runs in Docker and finds Seerr from there. In Docker, `localhost` or `127.0.0.1` is the Guiderr container itself, so Guiderr tries the Docker host (such as `172.18.0.1`), `host.docker.internal` and the container names `seerr`, `overseerr` and `jellyseerr` on port 5055 instead. A container name that cannot be reached is also tried on the Docker host; outside Docker it is tried on `127.0.0.1`. Each address is checked against Seerr's `/api/v1/status`, the first one that answers is used, and the panel says which one it found. An IP address or domain is used as typed. Reaching Seerr through the Docker host needs the Seerr port to be open; a firewall such as UFW can block traffic from containers to the host.
- If Guiderr says the address *answered with a web page*, the address goes to something other than Seerr's API, often a login page from a proxy in front of Seerr: use the local address instead. To check an address, open `<address>/api/v1/status` in a browser; Seerr answers with a short text that contains `"version"`.

### Repair seasons in Sonarr

Before 1.5.0, a series that was added to Sonarr could end up with every season unchecked, so the wished seasons were never downloaded. **Admin → Integrations → Repair seasons in Sonarr** finds them:

1. Click **Check Sonarr**. The list shows every wished series where a wished season still misses episodes but is not marked for download, with the seasons and who wished for them.
2. Untick any series you want to leave alone and click **Repair selected**.

The seasons and their episodes are marked for download and Sonarr searches for them. Seasons that are already downloaded, seasons nobody wished for, and wishes that are *Available* or *Declined* are left as they are. The same works for series imported from Seerr.

---

## Regretted wishes

Users can regret a wish they got and ask for it to be deleted from the server. The administrator always decides.

**The user:** Under **My wishes**, wishes that are *Approved*, *Downloading* or *Available* have a **Regret** button. The user can write why (optional) and send it. The wish then shows *Regretted – waiting for the administrator*, and **Withdraw regret** takes it back as long as the administrator has not decided. A wish the administrator chose to keep cannot be regretted again. The administrator's own wishes have no Regret button; the administrator can delete those in Sonarr/Radarr.

**The administrator** gets an e-mail (*Regret sent*) and a notification. The wish waits under **User wishes → Waiting for you** and counts in the badge. **Decide on regret** opens a window with the user's reason and what deleting would do, worked out from Sonarr/Radarr:

| The wish | Delete does this |
| --- | --- |
| A movie only this user wished for | The movie and its files are deleted from Radarr (regular or 4K). |
| Some seasons of a series | The files of those seasons are deleted, and the seasons and their episodes are no longer monitored in Sonarr, so they are not downloaded again. The rest of the series stays. |
| A whole series, or the last seasons that are left | The series and all its files are deleted from Sonarr. |
| A title or seasons other users have also wished for | What the others wished for stays. Only this user's wish is removed. |
| A title no longer in Sonarr/Radarr | Only the wish is removed. |

After deleting, Guiderr asks the media server to scan its libraries. Plex removes the title when **Empty trash automatically after every scan** is on (the default in Plex); Guiderr does not empty the Plex trash itself, because that would also remove titles that are missing for another reason, for example on a disk that is not mounted. Jellyfin and Emby remove titles whose files are gone when they scan.

Write an answer to the user if you like, and choose **Delete** or **Keep**. Keep leaves everything in Sonarr, Radarr and the media server. The user gets *Regret approved* or *Regret declined* by e-mail and as a notification, with your answer. A deleted wish gets the status *Removed*; the user can wish for the title again later, and the wish still counts towards the quota of the period it was made in. If Sonarr or Radarr cannot delete it, you see why and the regret stays waiting, so you can try again.

---

## E-mail notifications

E-mail is set up under **Admin → E-mail**. Eight kinds of e-mail are sent, and each can be switched on or off:

| Event | Recipient |
| --- | --- |
| New wish | The administrator: the addresses in *Administrator recipients*, or every administrator's e-mail address when the field is empty. |
| Wish approved | The person who made the wish |
| Standard instead of 4K | The person who made the wish: declined in 4K, approved in standard quality |
| Wish declined | The person who made the wish |
| Wish available | The person who made the wish |
| Regret sent | The administrator, as for new wishes |
| Regret approved | The person who regretted the wish |
| Regret declined | The person who regretted the wish |

A user's address is the e-mail address of their Plex account. Jellyfin and Emby do not share e-mail addresses: enter each user's address under **Admin → Jellyfin Users** (**Emby Users**), in the field *E-mail for notifications*. Users imported from Seerr bring their address along.

### Gmail
1. Turn on **2-step verification** for the Google account.
2. Create an **app password** at [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
3. Choose **Gmail** and enter the Gmail address and the app password. Your normal password does not work. The server `smtp.gmail.com:465` is used automatically.

### Your own SMTP server
Choose **Own SMTP server** and fill in server, port, security, username, password and sender address. Common combinations are *STARTTLS* on port 587 and *SSL/TLS* on port 465.

Use **Send test e-mail** to check the settings before saving.

> **Note:** The test e-mail uses what is in the fields, even before you save. Wish notifications, however, are only sent when **Send e-mail** is ticked and you have pressed **Save e-mail settings**. The E-mail tab shows a warning while e-mail is switched off, and the **System Log** says why an e-mail was not sent.

### Templates and macros
The subject and content of each e-mail can be edited. Macros are written as `<name>` and replaced with values for the wish, e.g. `<username>`, `<title>`, `<seasons>`, `<reason>` (why a wish was declined, also in 4K, or why the user regrets it; `<årsak>` in Norwegian), `<answer>` (the administrator's answer to a regret; `<svar>`), `<release_date>`, `<available_episodes>`, `<next_episode>`, `<next_episode_time>` and `<media_link>` (the title on the media server; `<medielenke>`). The full list is shown next to the template; clicking a macro inserts it at the cursor.

- `<logo>` inserts the e-mail logo. Without a separate e-mail logo, the main logo is used unless it is SVG.
- `<cover>` inserts the title's poster. It is fetched from TMDB and attached to the e-mail, so it also shows in mail programs that block external images. The default templates include it.

E-mails are written in the system language. Default templates that have not been edited follow the system language when you change it. Every macro also has a Norwegian name (e.g. `<brukernavn>`, `<hvis:…>`), and both names work in every template.

Text can be shown only when a macro has a value:

```
<if:next_episode>The next episode, <next_episode>, airs <next_episode_time>.</if>
<ifnot:next_episode>All episodes are out.</ifnot>
```

For series, `<next_episode>` is empty when all episodes are out, or when the rest of the season is released on the same day. The `<if:…>` block then disappears automatically.

**Send a test of this template** sends the template filled in with example data.

> Dates and times in e-mails follow the server's time zone. Set `TZ` in `.env` or `docker-compose.yml`.

---

## Webhooks and push notifications

Go to **Admin → Webhooks & Push**. The ready-made URLs are shown there, and you can set a **webhook secret** and an **ntfy topic**.

The format is:

```
http(s)://<your-address>/api/webhooks/<source>
```

| Source | URL ending | Where to add it |
| --- | --- | --- |
| Sonarr | `/api/webhooks/sonarr` | *Settings → Connect → + → Webhook* |
| Radarr | `/api/webhooks/radarr` | *Settings → Connect → + → Webhook* |
| Plex | `/api/webhooks/plex` | *Plex → Settings → Webhooks* (requires Plex Pass) |
| Jellyfin | `/api/webhooks/jellyfin` | The *Webhook* plugin: *Dashboard → Plugins → Webhook → Add Generic Destination* |
| Emby | `/api/webhooks/emby` | *Settings → Notifications → Add Notification → Webhooks* |

**The webhook secret is required.** Calls without the right secret are rejected with `401`. A new installation gets a random secret that is never shown, so:

1. Enter your own secret in the **Webhook secret** field and save. You can create a random one with `openssl rand -hex 16`.
2. Send it with every call, either as the header `x-webhook-secret: <secret>` or by adding `?secret=<secret>` to the URL.

Sonarr/Radarr webhooks move wishes to *Downloading* (`Grab`) and *Available* (`Download`), and the guide is updated right away. Without webhooks the same happens at the automatic check every 10 minutes.

Plex and Emby cannot send custom headers, so use `?secret=` there, for example:
```
https://media.example.com/api/webhooks/plex?secret=<secret>
```

The webhook sender must be able to reach Guiderr. When everything runs on the same Docker network, use `http://Guiderr:3000/api/webhooks/...` or the service name `http://guiderr:3000/...`.

---

## Reverse proxy and HTTPS

If the portal is used outside your home network, put it behind a reverse proxy with HTTPS.

### Caddy
```caddyfile
media.example.com {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3000
}
```

### Nginx
```nginx
server {
    listen 443 ssl http2;
    server_name media.example.com;

    # ssl_certificate and ssl_certificate_key go here (e.g. from Certbot)

    client_max_body_size 10M;   # room for logo uploads

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### Traefik (labels on the `guiderr` service)
```yaml
    labels:
      - "traefik.enable=true"
      - "traefik.http.routers.guiderr.rule=Host(`media.example.com`)"
      - "traefik.http.routers.guiderr.entrypoints=websecure"
      - "traefik.http.routers.guiderr.tls.certresolver=letsencrypt"
      - "traefik.http.services.guiderr.loadbalancer.server.port=3000"
```

---

## Updating, backup and restore

### Updating

**Guiderr tells you about new versions.** It asks GitHub for the newest release when it starts and every six hours (no data about your installation is sent). When a newer version is out, every administrator gets a notification once, and a banner at the top of the page until they update or hide it for that version. **Admin → Updates** shows the version you run, the newest one, a link to what is new, and how to update. Set `GUIDERR_UPDATE_CHECK=false` to turn the check off.

**Without Docker: one click.** An install that is a git clone (the [install script](#install-script-linux)'s Node.js install, or a manual `git clone`) shows **Update to x.y.z**. Guiderr then:

1. fetches the newest version from GitHub (`git fetch` and `git reset --hard` to `main`),
2. installs its packages (`npm ci`) and builds it (`npm run build`),
3. restarts: under `systemd` (as the install script sets it up) or `pm2` the service starts it again; started by hand (`npm start`) it starts a new copy of itself in the same terminal.

The page shows each step and reloads when Guiderr is back, a minute or two later. Your data, `.env` and `data/` are not touched. If a step fails, the previous version is put back and built again, so Guiderr keeps running as before, and the panel shows the error.

The button is replaced by the manual commands, with the reason, when Guiderr cannot update itself: the folder is not a git clone or `git` is missing, it is not on the `main` branch, files have been changed by hand (an update would overwrite them), the folder is not writable by the user Guiderr runs as, `NODE_ENV` is not `production`, or `GUIDERR_SELF_UPDATE=false` is set.

**With Docker: update the container.** A container cannot replace its own image, so the panel and the banner show the commands instead. Installed with the [install script](#install-script-linux)? Run it again, or `curl -fsSL https://raw.githubusercontent.com/Emigrante/guiderr/main/install.sh | sudo bash -s -- --update`.

Docker does not check for new versions by itself: `docker compose up -d` uses the image that is already downloaded. To update, run on the server:

```bash
cd ~/guiderr
docker compose pull
docker compose up -d
docker image prune -f   # optional: remove old image versions
```
Your data in `./data` is kept, and older data is upgraded automatically at start-up. Browsers that still have the old version open load the new one by themselves.

> For automatic updates you can use [Watchtower](https://containrrr.dev/watchtower/). It watches `latest` and replaces the container when a new image is published.

If you build it yourself: `git pull` and `docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build`.

Without Docker, by hand (the same as the update button does):
```bash
git pull
npm ci
npm run build
sudo systemctl restart guiderr
```

### Backup
```bash
docker compose stop
tar -czf guiderr-backup-$(date +%F).tar.gz data
docker compose start
```
The archive contains both `store.json` and `.instance-secret`.

### Restore
```bash
docker compose down
tar -xzf guiderr-backup-YYYY-MM-DD.tar.gz
sudo chown -R 1000:1000 data
docker compose up -d
```

### Starting over
Stop the container, delete the contents of `./data` and start again. The next sign-in becomes the new administrator and chooses the media server again.
```bash
docker compose down
rm -rf data/* data/.instance-secret
docker compose up -d
```

---

## Troubleshooting

| Problem | Solution |
| --- | --- |
| `no matching manifest for linux/arm64` (or `linux/arm/v7`) | `linux/arm64`: the image has been built for 64-bit ARM since 2.3.5. Run `docker compose pull` again. `linux/arm/v7` or `v6`: the system is 32-bit, which Guiderr does not support. Install a 64-bit system, see [Raspberry Pi](#raspberry-pi). |
| The container keeps restarting, or the log shows `EACCES` | The data folder is owned by `root`. Run `sudo chown -R 1000:1000 data` and `docker compose restart`. |
| `port is already allocated` / `EADDRINUSE` | Port 3000 is in use. Set `PORT=3001` (or another free port) in `.env` and run `docker compose up -d`. |
| Cannot reach Plex, Jellyfin, Emby, Sonarr or Radarr from the container, or `fetch failed` on the guide | The message says why: `ENOTFOUND` means the name (e.g. `sonarr`) is unknown, often because the Guiderr container is no longer on the same Docker network after it was recreated; `ECONNREFUSED` means wrong IP or port, or the service is down. For Sonarr and Radarr, Guiderr already tries the Docker host and the usual container names (see [First-time setup](#first-time-setup)), and *Also tried* lists those addresses; if none answered, a firewall such as UFW may block traffic from containers to the host. Test with `docker exec Guiderr wget -qO- -T 5 http://sonarr:8989/api/v3/system/status`. `localhost` inside the container is the container itself. Use the host's LAN IP (e.g. `http://192.168.1.50:32400`), or put the services on the same Docker network ([see above](#next-to-plex-and-the-arrs-in-an-existing-docker-composeyml)). |
| Import from Seerr fails with `Unexpected token '<'`, *Something went wrong (HTTP 502)* or *answer from something other than Guiderr* | A reverse proxy in front of Guiderr (Cloudflare, Synology, Nginx Proxy Manager with error pages) replaced Guiderr's error with its own page. Update to 1.5.2 or newer, which lets the message through, or open Guiderr directly (e.g. `http://192.168.1.10:3000`) and try again to see the real error. |
| Import from Seerr: *answered with a web page* | The Seerr address leads to a web page, not Seerr's API: a path after the address, a login page from a proxy, or another program. Use the local address, e.g. `http://192.168.1.10:5055`. See [Moving from Seerr](#moving-from-seerr). |
| Import from Seerr: *could not reach* (`ECONNREFUSED`, `ENOTFOUND`, no answer) | Guiderr cannot reach Seerr at the typed address nor at the ones listed after *Also tried*. Use the server's LAN IP, e.g. `http://192.168.1.10:5055`, or the Seerr container name on the same Docker network, and check that the port is right and not blocked by a firewall. |
| A regretted title was deleted but is still in Plex | Plex removes it on the next scan only when **Settings → Library → Empty trash automatically after every scan** is on. Turn it on, or choose **Empty Trash** on the library in Plex. |
| Wished seasons are unchecked in Sonarr and are not downloaded | Use **Admin → Integrations → Repair seasons in Sonarr**. See [Repair seasons in Sonarr](#repair-seasons-in-sonarr). |
| After updating to 1.8.0 the container keeps restarting, and `docker logs Guiderr` shows `Cannot find module '/app/src/changelog.ts'` | A file was missing from the 1.8.0 image. Update to 1.8.1 or newer: `docker compose pull` and `docker compose up -d`. Your data is not affected. |
| The Plex sign-in does not open a window | The browser is blocking pop-ups. Allow pop-ups for the address and try again. |
| Jellyfin or Emby: *could not reach the server* on the first sign-in | The address is used by Guiderr, not by your browser: from a container, `localhost` is the Guiderr container itself. Use the server's LAN IP (`http://192.168.1.10:8096`) or its container name on a shared Docker network (`http://jellyfin:8096`). |
| Jellyfin or Emby: *must be an administrator* on the first sign-in | The first account becomes Guiderr's administrator and its sign-in is Guiderr's connection to the server, so it must be an administrator on the media server. Ordinary users can sign in afterwards. |
| *Available* is not a link | The title was not found on the media server by its TMDB or TVDB id (check the match there), or has just arrived. If no title has a link on Jellyfin or Emby, fill in **Address for users**. See [Links to the media server](#links-to-the-media-server). |
| Quick Connect is turned off | Turn it on in Jellyfin under *Dashboard → General → Quick Connect*, or sign in with the password. |
| The portal shows demo titles and the user `henrik_admin` | The installation was started without `NODE_ENV=production`, or with `DEMO_SEED=true`. Stop it, empty `data/` and start again with the right setting. |
| Stored API keys stop working after moving or restoring | `.instance-secret` is missing, or `SESSION_SECRET` was changed. Restore the file from a backup, or enter the keys again. |
| Webhooks answer `401 Invalid webhook secret` | The secret is missing or wrong. Set your own under **Admin → Webhooks & Push** and send it as described in [Webhooks and push notifications](#webhooks-and-push-notifications). |
| The server stops with `Could not read or create the encryption key` | The data folder is not writable. Run `sudo chown -R 1000:1000 data` (Docker) or give the service user ownership of the folder. |
| `npm start` fails with `Unknown file extension ".ts"` | Node is older than 22.18. Upgrade Node. |

Useful commands:
```bash
docker logs -f Guiderr              # live log
docker ps --filter name=Guiderr     # status and health
docker exec -it Guiderr sh          # shell inside the container
curl http://localhost:3000/api/health # health check
```

---

## Development

```bash
git clone https://github.com/Emigrante/guiderr.git
cd guiderr
npm install
npm run dev
```

`npm run dev` starts the server with Vite and hot reload on `http://localhost:3000`. In development mode a new installation starts with demo data and a signed-in test user, so you can click around without a media server. The guide shows demo data until Sonarr and Radarr are set up.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with demo data and hot reload. |
| `npm run lint` | Type check with TypeScript. |
| `npm run build` | Builds the web interface into `dist/`. |
| `npm start` | Starts the server (use `NODE_ENV=production` in production). |

> The development server and production use the same `data/` folder when run from the same directory. Delete `data/` before testing a clean production installation locally.

**Translations** live in `src/i18n/` (the app and admin panel; the list of languages is in `src/i18n/languages.ts`), `server/i18n.ts` (messages from the server), `src/utils/emailTemplate.ts` (e-mail templates and macros) and the message catalogue in `install.sh`. A new language needs an entry in each of them, and a TMDB language and region in `server/tmdb.ts`.

Contributions are welcome. Open an issue first for larger changes, and open pull requests against `main`.

---

## Versions and releases

The running version is shown at the bottom of the **admin panel**, e.g. `Guiderr v<version> · commit <commit> · built <date>`, and in `/api/health`:

```bash
curl http://localhost:3000/api/health
# {"status":"ok", "version":"<version>", "commit":"<commit>", "buildDate":"<date>", ...}
```

The commit links to the change on GitHub, so you can see exactly which code the server runs.

Every push to `main` runs the GitHub Actions workflow **Docker image** (`.github/workflows/docker-publish.yml`), which:

1. **Raises the version automatically.** The last number of the previous version goes up by one, and the new version is saved as a tag on GitHub.
2. **Builds the image** for `amd64` and `arm64`, with version, commit and build date included. It is started on a machine of each kind first, and nothing is published if it does not start.
3. **Publishes** it as `ghcr.io/emigrante/guiderr:latest`.
4. **Creates a release** on GitHub, *Guiderr X.Y.Z*, with the What's new text for the version and the changes since the previous one. The notes are made by `scripts/release-notes.ts`.

**The install script:** A change to `install.sh` or `docker-compose.yml` runs the workflow **Test install.sh** (`.github/workflows/test-install.yml`). It installs Guiderr for real on Ubuntu, with Docker and Nginx and as a Node.js service, answering the questions in different languages, and then updates both. It also does dry runs on Debian, Ubuntu, Fedora, Rocky Linux, Arch, openSUSE and Alpine in every language, and runs ShellCheck. The script under test is the one in the commit, but it downloads the published image and code, so test a change that needs a new image after it is released. To run the tests without a change, choose **Run workflow** on the workflow's page under **Actions**.

**Bigger version jumps:** Raise the minor or major number of `"version"` in `package.json`. The next push to `main` uses that number and continues from there. A lower number than the latest version is ignored, so the version never goes backwards.

**What's new:** Add an entry at the top of `src/changelog.ts` for each new minor version, with a few lines in each language. The administrator sees it in a window the first time they sign in after the update. A patch release with news (1.5.1, 1.5.2 …) gets its own item under `updates` in its x.y.0 entry. Do not add lines to an entry that is already released: the window shows only what is newer than the version the administrator last saw.

---

## Acknowledgements

- Metadata, posters and localized titles come from [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB.
- IMDb ratings (optional) come from [OMDb](https://www.omdbapi.com/), whose content is licensed under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/).
- Guiderr is an independent project and is not affiliated with or endorsed by Plex, Inc., Jellyfin, Emby, Sonarr, Radarr, IMDb or OMDb.

---

## License

Guiderr is made by **Emigrante** and licensed under the [MIT License](../LICENSE).

Copyright (c) 2026 Emigrante
