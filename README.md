# SocialSwitch

A modern Linux desktop shell for keeping separate Snapchat, TikTok and Instagram web sessions in one Electron app.

## Requirements

- CachyOS / Arch Linux (64-bit)
- Node.js and npm
- An internet connection

## Install on CachyOS

```bash
sudo pacman -Syu
sudo pacman -S --needed nodejs npm
```

Extract the project, enter its folder, install dependencies and launch:

```bash
cd socialswitch
npm install
npm start
```

The first `npm install` downloads Electron and electron-builder. You do not need to install the system `electron` package separately.

## Build an AppImage

```bash
npm run dist
```

The AppImage will be created in `dist/`. Make it executable and launch it:

```bash
chmod +x dist/*.AppImage
./dist/*.AppImage
```

## How accounts work

- Every account has a unique persistent Chromium session partition.
- Cookies, local storage and cache are stored separately per account.
- Switching accounts reuses the saved session instead of logging out.
- Right-click an account in the sidebar to remove it. Removing an account deletes that profile's local session data too.
- Session data is stored in Electron's application data directory, normally `~/.config/socialswitch/`.

## Important limitations

SocialSwitch is a third-party browser shell, not an official client or an API integration. It does not bypass platform restrictions, verification, device limits, or anti-automation checks. Some features may be unavailable in embedded Chromium, and platforms may block or restrict third-party clients. Snapchat Web in particular may impose its own login/device limitations.

Use official platform sign-in pages. Do not enter credentials into any page other than the platform's own HTTPS domain. This prototype does not automate posting, scraping, messaging, or other account actions.

## Removing the app

Close SocialSwitch, then remove the project folder. To also delete all local account sessions and app settings:

```bash
rm -rf ~/.config/socialswitch
```

## Troubleshooting

### AppImage does not start

Try launching it from a terminal to see the error. On some systems, the AppImage runtime may need FUSE 2 compatibility:

```bash
sudo pacman -S --needed fuse2
```

### Blank or failed social page

Use the reload button. Some sites may refuse embedded browsers or require a supported browser. This is a platform compatibility limitation, not necessarily an Electron installation problem.

### Reset one account

Right-click that account in the sidebar and confirm removal. Add it again to create a fresh session.

## Project structure

```text
socialswitch/
├── assets/
│   └── icon.png
├── src/
│   ├── index.html
│   ├── main.js
│   ├── preload.js
│   ├── renderer.js
│   └── styles.css
├── package.json
└── README.md
```
