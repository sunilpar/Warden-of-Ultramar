# Warden of Ultramar

Co-op top-down action RPG. A Colyseus server (`server/`) decides everything; a Three.js client (`client/`) draws it.

## Set up on a new computer

Needs [Node.js](https://nodejs.org) 22 or newer. In the repo folder, once:

```
npm install --prefix server
npm install --prefix client
```

## Play

In two terminals:

```
npm start --prefix server
npm start --prefix client
```

Then open http://localhost:1234.

- Only looking at the art, without a server: only the second command, then http://localhost:1234/?demo
- Phones and other PCs on the same network: [docs/THREE_CLIENT.md](docs/THREE_CLIENT.md#play-from-other-pcs-and-phones)

## The drawings

The game loads packed pictures from `client/public/ink/`, which are in git. The Aseprite files they come from (`client/art-src/`, about 115 MB) are not. On a new computer, draw them again with `npm run figures` and `npm run cards` in `client/` (needs Chrome or Edge). Files edited by hand must be added once with `git add -f`, or the edits stay on one computer.

## More

[CLAUDE.md](CLAUDE.md) lists all commands and where things are. The rest is in [docs/](docs).
