# ANIME CLASH

Prototype of a 2.5D pixel-art team fighting game for the browser. The fighters, names, art and sound are original.

## Run

```
npm install
npm run dev      # bakes art to public/generated, then serves the game
npm test         # bakes art, then runs unit and architecture tests
npm run typecheck
npm run build
npm run bench    # simulation cost per tick (1v1)
```

Controls: arrows move and guard (down), up jumps, W/S step in depth, Z light, X heavy, C special, V throw, D super.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design, what is built, and what is not yet.
