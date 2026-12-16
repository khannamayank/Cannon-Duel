# 💥 Cannon Duel

A free two-player online artillery game for the browser. Aim, factor in the wind, and blast your friend's cannon, taking turns from anywhere in the world. Create a room, share the 4-letter code, and the match starts the moment your friend joins.

<!-- Add a screenshot or GIF: save it as screenshot.png in the repo, then uncomment -->
<!-- ![Cannon Duel gameplay](screenshot.png) -->

## Features
- Real-time online 1v1 with room codes and invite links
- Turn-based artillery with a random hilly battlefield each match
- Wind that changes every turn
- Destructible terrain: shells blast craters in the ground
- Three weapons: Normal (unlimited), Heavy (bigger blast), Triple (3-shell spread)
- 30-second turn timer, rematch button and win counter
- Quick emoji reactions
- Works on mobile and desktop: slider controls, drag-to-aim, keyboard shortcuts

## How to play
1. Each player has a cannon. Take turns firing. Bring your opponent's health from 100 to 0 to win.
2. Set **angle** and **power** with the sliders, or drag on the battlefield (pull back like a slingshot).
3. Watch the **wind arrow**. It pushes your shell sideways.
4. Weapons: 💣 Normal (unlimited), 🔥 Heavy (2 per match), 🎯 Triple (2 per match).
5. Keyboard: ↑ ↓ angle, ← → power, Space to fire.
6. Your own blast can hurt you too. Miss your turn timer and the turn is skipped.

## Tech stack
- **Client:** HTML5 canvas, vanilla JavaScript, no build step
- **Server:** Node.js + [`ws`](https://github.com/websockets/ws). The server is authoritative: it simulates every shell, damage and terrain change, so players can't cheat.

## Project structure
```
cannon-duel/
  server.js        Game server: rooms, turns, shell physics, terrain, damage
  public/
    index.html     The whole game client
  package.json
  package-lock.json
  render.yaml      Render deployment blueprint
  .gitignore
  LICENSE
```

## Run locally
Requires Node.js 18+.
```bash
npm install
npm start
```
Open http://localhost:3000 in two browser tabs. Create a room in one and join with the code in the other.
Different port: `PORT=3001 npm start` (PowerShell: `$env:PORT=3001; npm start`).

## Put it on GitHub
Create an empty repo on github.com (no README or .gitignore), then:
```bash
git init
git add .
git commit -m "Cannon Duel"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/cannon-duel.git
git push -u origin main
```

## Deploy on Render
GitHub Pages cannot run the WebSocket server, so use Render (or any Node host).
1. On [render.com](https://render.com): **New > Web Service**, connect the repo.
2. Runtime **Node**, Build Command `npm install`, Start Command `npm start` (or **New > Blueprint** to use `render.yaml`).
3. Open the URL Render gives you, create a room, and send the code to your friend.

Notes: the free plan sleeps when idle (first load can take about 30 seconds). Rooms live in memory and reset on restart. A refresh leaves the room, so rejoin with the code.

## Configuration
Game balance lives at the top of `server.js`: gravity `G`, wind strength `WF`, turn length `TURN`, starting health `HP`, and the `WEAPONS` table (blast radius, damage, shell count).

## Troubleshooting
- **index.html not found:** keep `index.html` inside a `public` folder next to `server.js`.
- **Cannot find module 'ws':** run `npm install`.
- **Cannot reach the server:** open the game through the server URL, not by double-clicking the HTML file.

## Roadmap ideas
- Tank movement, more weapons, and best-of-3 matches
- Spectators and reconnecting after a refresh
- Sound and graphics polish

## License
MIT. See [LICENSE](LICENSE).
