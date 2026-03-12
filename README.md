# Guitar Repertoire

A lightweight browser app for tracking guitar songs you want to learn, are learning, or already know.

## Features

- Three statuses: `not learned`, `learning`, and `learned`
- Home screen choices for:
  - learning a new song
  - continuing a song in progress
  - replaying an older learned song
- For learned songs, tracks the last time you logged a full playthrough
- Stores tabs, tutorial links, and notes for each song
- Persists songs through the local Node server into `data/songs.json`

## Run it

Use Node to run the app locally:

```bash
nvm use
npm run dev
```

Then open [http://127.0.0.1:3000](http://127.0.0.1:3000) in your browser.

## Project setup

- `package.json` manages project scripts
- `.nvmrc` tells `nvm` to use the repo's preferred Node line
- `server.js` serves the app and exposes a tiny JSON API at `/api/songs`
- `data/songs.json` is where your repertoire is stored on disk while the app runs locally
