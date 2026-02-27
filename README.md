# Bela's Math Match（数字消除）

A responsive math puzzle web game built with React + Tailwind CSS.

## Gameplay

- Click any tiles in the grid (not required to be adjacent).
- If selected numbers add up to the target value, selected tiles are removed.
- Gravity drops remaining tiles downward.
- If a new row needs to be added but the top row is occupied, the game ends.

### Modes

- `Classic Mode`: every successful match adds one new row.
- `Time Mode`: each round has a countdown; timeout adds one row and gives no points.

## Local Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```

## Deploy to Vercel

1. Push this project to GitHub.
2. Import the repo in Vercel.
3. Framework preset: `Vite` (auto-detected).
4. Build command: `npm run build`
5. Output directory: `dist`

