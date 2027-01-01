<p align="center">
  <img src="src/assets/images/guiderr-logo.svg" alt="Guiderr" width="520">
</p>

<p align="center">
  <strong>A TV and movie guide and request portal for your Plex, Jellyfin or Emby server.</strong><br>
  See what is coming to your server, and let your users wish for what is missing.<br>
  <a href="https://www.guiderr.site"><strong>www.guiderr.site</strong></a>
</p>

<p align="center">
  <a href="https://github.com/Emigrante/guiderr/releases"><img src="https://img.shields.io/github/v/tag/Emigrante/guiderr?label=version&sort=semver" alt="Version"></a>
  <a href="https://github.com/Emigrante/guiderr/actions/workflows/docker-publish.yml"><img src="https://github.com/Emigrante/guiderr/actions/workflows/docker-publish.yml/badge.svg" alt="Docker image"></a>
  <a href="https://github.com/Emigrante/guiderr/pkgs/container/guiderr"><img src="https://img.shields.io/badge/ghcr.io-emigrante%2Fguiderr-2496ED?logo=docker&logoColor=white" alt="Docker image on ghcr.io"></a>
  <img src="https://img.shields.io/badge/platform-amd64%20%7C%20arm64-555" alt="amd64 and arm64">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Emigrante/guiderr" alt="MIT License"></a>
</p>

---

Guiderr is a self-hosted web app that sits next to **Plex**, **Jellyfin** or **Emby**, and **Sonarr** and **Radarr**. Its front page is a guide to what is arriving on your server over the coming days: new episodes, premieres, finales and digital movie releases. Your users sign in with their account on your media server, browse popular titles that are not on the server yet, and send a wish. You approve it, and it goes straight into Sonarr or Radarr.

It runs as a single Docker container, needs no database, and is available in **13 languages**: English (UK and US), Danish, German, Spanish, French, Italian, Dutch, Norwegian, Polish, Portuguese (Brazil), Finnish and Swedish.

> Bug reports and ideas are welcome under [Issues](https://github.com/Emigrante/guiderr/issues).

<p align="center">
  <img src="docs/images/guide.jpg" alt="The guide: what is arriving on the server today, with premieres, finales and availability" width="900">
</p>

## Screenshots

<table>
  <tr>
    <td colspan="2"><img src="docs/images/discover.jpg" alt="Add a wish with top lists, streaming services, genres and themes"><br><sub><b>Add a wish.</b> Find titles that are not on the server by top list, streaming service, genre or theme.</sub></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/images/ratings.jpg" alt="A poster with the ratings from TMDB and IMDb in the corner" width="220"><br><sub><b>Ratings.</b> The posters show the rating from TMDB, and from IMDb with a free OMDb key.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/wishes.jpg" alt="User wishes waiting for approval, with a badge in the menu"><br><sub><b>User wishes.</b> Other users' wishes on their own page, with a badge counting those waiting. Approved titles go straight to Sonarr or Radarr.</sub></td>
    <td width="50%"><img src="docs/images/language.jpg" alt="Language menu"><br><sub><b>13 languages.</b> Each user picks their own; the administrator sets the system default.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/admin.jpg" alt="Admin panel with Plex and TMDB settings"><br><sub><b>Admin panel.</b> Connect the media server, TMDB, Sonarr and Radarr, and test before saving.</sub></td>
    <td width="50%"><img src="docs/images/branding.jpg" alt="Logo and colour palette settings"><br><sub><b>Your own look.</b> Upload a logo and the colour palette follows it.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/email.jpg" alt="E-mail template editor with macros and a preview that includes the poster"><br><sub><b>E-mail templates.</b> Edit every e-mail with macros such as <code>&lt;cover&gt;</code>, with a live preview.</sub></td>
    <td width="50%"><img src="docs/images/whatsnew.jpg" alt="What's new window shown to the administrator after an update"><br><sub><b>What's new.</b> After an update the administrator sees what changed the first time they sign in.</sub></td>
  </tr>
</table>

## Features

**The guide**
- New episodes and digital movie releases from Sonarr and Radarr, day by day, with posters.
- Green when a title is on the server (with the time it arrived), red when it is missing or not out yet.
- Series and season premieres, season, mid-season and series finales, and 4K marks, also when one Sonarr or Radarr handles both HD and 4K.
- **Straight to the title:** *Available* is a link that opens the title in Plex, Jellyfin or Emby, in the guide, on wishes and in the title window, and the e-mail that a wish is ready has the same link.
- **Upcoming movies:** movies in Radarr that are still waiting for a digital release.

**Wishes**
- Browse movies and series that are not on your server by top list (trending, top rated, in cinemas now, box office hits, on TV now, and with Trakt: most watched and most downloaded), streaming service (Netflix, HBO Max, Disney+, NRK TV …), 22 genres or theme, or search by title or IMDb link. Choose whether the lists include or exclude Asian titles. Posters show the TMDB rating, and with OMDb the IMDb rating too.
- Choose seasons and 4K; seasons already on the server or already wished for are shown but locked. Titles you have in HD can be wished for in 4K, with separate 4K servers or one Sonarr/Radarr for both.
- Other users' wishes have their own **User wishes** page for the administrator, with a badge counting those waiting.
- Click a wish to see the title (poster, overview, genres, rating, who wished for it, and with OMDb its IMDb rating) and, for series, which seasons were wished for, which were not and which are already on the server. Approve right there with folder (showing free space), quality profile and tags, and add or leave out seasons; the title is added to Sonarr or Radarr and searched for. The quality profile you chose the last time is picked for you. A title that is already there keeps its folder and gets the profile you choose. Only the wished seasons are monitored in Sonarr, and Guiderr checks afterwards that they really are, so they are downloaded. The wish turns *Available* by itself when the download is done.
- **Decline with a reason:** when you decline a wish you can write why (optional). The user sees it on the wish, in an in-app notification and in the e-mail.
- **Standard instead of 4K:** a 4K wish can be declined in 4K and approved in standard quality in one go, with an optional reason. It goes to the regular Sonarr/Radarr, and the user is told in the app and by e-mail.
- **Regret a wish:** users can regret a wish they got and ask for it to be deleted, with an optional reason. The administrator is told, sees exactly what would be deleted, and chooses **Delete** or **Keep**, with an optional answer. Delete removes the movie, or the wished seasons of a series, with their files from Sonarr/Radarr, and the media server scans the library afterwards. What other users have wished for is kept. The user gets the decision by e-mail and in the app.
- **Repair seasons in Sonarr:** finds wished series where a wished season is not marked for download (left behind by versions before 1.5.0) and marks it and searches for it with one click, under **Admin → Integrations**.
- Quotas per user (per day, week, month or year, or unlimited) and per-user permissions for movies, series and 4K.
- **Coming from Overseerr, Jellyseerr or Seerr?** Import your users and their earlier requests from the admin panel, everyone at once or user by user, so they can see what they have wished for. Imported requests keep their status and do not count towards the quota.

**Notifications**
- E-mail through Gmail or any SMTP server, with editable templates in every language. Macros include the title's poster (`<cover>`), your logo, seasons, the reason a wish was declined or regretted, the administrator's answer, and when the next episode airs.
- In-app notifications, push through ntfy / UnifiedPush, and webhooks from Sonarr, Radarr, Plex, Jellyfin and Emby.

**Your server, your look**
- One media server per installation, chosen when setting up: **Plex** (sign-in through plex.tv), **Jellyfin** (username and password, or Quick Connect) or **Emby** (username and password). The first account to sign in becomes the administrator; on Jellyfin and Emby it must be an administrator on the server.
- **More administrators:** give any user the administrator role in Guiderr. They do not need to be an administrator on the media server, and get no extra rights there.
- Upload your own logo, and the colour palette follows it. Favicon, e-mail logo and a logo watermark too.
- Titles are shown in each user's language where TMDB has a translation.
- API keys, passwords and media server tokens are stored encrypted (AES-256-GCM).

## Quick start

You need a Linux server, a Raspberry Pi ([64-bit](docs/GUIDE.md#raspberry-pi)), a Windows PC or Windows Server ([installer](docs/GUIDE.md#windows-installer)), or Docker on another system, a Plex, Jellyfin or Emby server, Sonarr and/or Radarr, and a free [TMDB API key](https://www.themoviedb.org/settings/api). A free [Trakt](https://trakt.tv/oauth/applications) Client ID and a free [OMDb](https://www.omdbapi.com/apikey.aspx) API key are optional.

### Install script (Linux)

```bash
curl -fsSL https://raw.githubusercontent.com/Emigrante/guiderr/main/install.sh | sudo bash
```

The script:

- **Finds your Linux distribution** by itself, or lets you pick it: Debian, Ubuntu, Linux Mint, Raspberry Pi OS, Fedora, RHEL, Rocky Linux, AlmaLinux, CentOS Stream, Arch, Manjaro, openSUSE or Alpine.
- **Installs Guiderr with Docker** (and Docker itself if needed), or **as a Node.js service** if you prefer that.
- **Can set up a web server** in front of Guiderr, either **Nginx**, **Apache** or **Caddy**, for your domain, with a free HTTPS certificate from Let's Encrypt. You can also skip this and open Guiderr on port 3000.
- **Updates Guiderr** when you run it again.

Want to read it first? `curl -fsSLO https://raw.githubusercontent.com/Emigrante/guiderr/main/install.sh`, then `less install.sh` and `sudo bash install.sh`. All options and the answers it asks for are in the [documentation](docs/GUIDE.md#install-script-linux).

### Docker Compose

```bash
mkdir -p ~/guiderr/data && cd ~/guiderr
sudo chown 1000:1000 data          # the container runs as UID 1000
curl -fsSLO https://raw.githubusercontent.com/Emigrante/guiderr/main/docker-compose.yml
docker compose up -d
```

On Windows, use the [installer](docs/GUIDE.md#windows-installer), which runs Guiderr as a service, or [Docker Desktop](docs/GUIDE.md#windows-docker-desktop).

Or add it to your own `docker-compose.yml`:

```yaml
services:
  guiderr:
    image: ghcr.io/emigrante/guiderr:latest
    container_name: Guiderr
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      TZ: Europe/London   # your time zone
    volumes:
      - ./data:/app/data
```

### First steps

Open `http://<server-ip>:3000` (or your domain, if the install script set up a web server):

1. Pick your language in the drop-down, **sign in** and choose your media server: Plex, Jellyfin or Emby. The first account becomes the administrator. For Jellyfin and Emby you also give the server's address (such as `http://192.168.1.10:8096`) and sign in with an administrator account on it.
2. In **Admin → Integrations**, check the media server (for Plex, choose your server), paste your TMDB key, and connect Sonarr and Radarr. Guiderr knows whether it runs in Docker: if a Sonarr/Radarr address does not reach it from there (such as `localhost` inside a container), it tries the Docker host and the usual container names, checks them with the API key and tells you where it found it. Optionally add a free Trakt Client ID for the *Most watched* and *Most downloaded* lists, and to fill in when a search finds little on TMDB or a series has no TVDB id there, and a free OMDb API key to show IMDb ratings.
3. Share the address with your users. Everyone with an account on your media server can sign in.
4. Used Seerr before? In **Admin → Plex Users** (Jellyfin Users, Emby Users) **→ Import from Seerr**, enter the Seerr address (the one you open Seerr with, e.g. `http://192.168.1.10:5055`, not a login page in front of Seerr) and API key. Guiderr knows whether it runs in Docker: if the address does not reach Seerr from there (such as `localhost` inside a container), it tries the Docker host and the usual Seerr container names and tells you where it found Seerr. Then import the users you want and their request history. See [Moving from Seerr](docs/GUIDE.md#moving-from-seerr).
5. Added series with an earlier version and the wished seasons are unchecked in Sonarr? Run **Admin → Integrations → Repair seasons in Sonarr**. See [Repair seasons in Sonarr](docs/GUIDE.md#repair-seasons-in-sonarr).

Running it on Portainer, Unraid or Synology, without Docker, or behind a reverse proxy is covered in the [documentation](docs/GUIDE.md#installation).

## Updating

Guiderr checks GitHub for new versions. When one is out, the administrator gets a notification and a banner at the top of the page, and **Admin → Updates** says what to do:

- **Without Docker** (the install script's Node.js install, or a `git clone`): click **Update to x.y.z**. Guiderr fetches the new version, builds it and restarts by itself, and the page reloads when it is back. If something fails, the previous version is put back.
- **With Docker:** the container must be updated. The panel shows the commands below.

Installed with the script? You can also run it again, or update without questions:

```bash
curl -fsSL https://raw.githubusercontent.com/Emigrante/guiderr/main/install.sh | sudo bash -s -- --update
```

With Docker Compose:

```bash
docker compose pull
docker compose up -d
```

Always use the `:latest` image; it is the newest release. Your data in `./data` is kept and upgraded automatically. After an update the administrator sees a short **What's new** window the first time they sign in. See [Updating](docs/GUIDE.md#updating) for manual installs and how to turn the check off.

Guiderr does not start after an update? `docker logs Guiderr` (or `journalctl -u guiderr` without Docker) says why; see [Troubleshooting](docs/GUIDE.md#troubleshooting). Running 1.8.0 in Docker: update to 1.8.1, which fixes a file missing from that image.

## Documentation

The full guide is in [docs/GUIDE.md](docs/GUIDE.md):

- [Installation](docs/GUIDE.md#installation): Docker Compose, next to existing \*arr containers, Docker CLI, Portainer/Unraid/Synology, Windows with Docker Desktop, building from source, Node.js and systemd
- [Environment variables](docs/GUIDE.md#environment-variables) and [storage](docs/GUIDE.md#storage-and-data)
- [First-time setup](docs/GUIDE.md#first-time-setup) and how a wish flows through the system
- [E-mail notifications](docs/GUIDE.md#e-mail-notifications): Gmail, SMTP, templates and macros
- [Webhooks and push notifications](docs/GUIDE.md#webhooks-and-push-notifications)
- [Reverse proxy and HTTPS](docs/GUIDE.md#reverse-proxy-and-https): Caddy, Nginx, Traefik
- [Updating, backup and restore](docs/GUIDE.md#updating-backup-and-restore)
- [Troubleshooting](docs/GUIDE.md#troubleshooting)

## Contributing

Issues and pull requests are welcome. For larger changes, please open an issue first.

```bash
git clone https://github.com/Emigrante/guiderr.git
cd guiderr
npm install
npm run dev      # http://localhost:3000, with demo data and a signed-in test user
npm run lint     # type check
```

Open pull requests against `main`. Translations live in `src/i18n/`, `server/i18n.ts` and `src/utils/emailTemplate.ts`. See [Development](docs/GUIDE.md#development) for more.

## Acknowledgements

Metadata, posters and localized titles come from [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB. IMDb ratings (optional) come from [OMDb](https://www.omdbapi.com/), whose content is licensed under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/).

Guiderr is an independent project and is not affiliated with or endorsed by Plex, Inc., Jellyfin, Emby, Sonarr, Radarr, IMDb or OMDb.

## Support the Project

If you enjoy Guiderr and want to support further development, feel free to buy me a coffee!

[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/emiman)

## License

[MIT](LICENSE) © 2026 Emigrante
