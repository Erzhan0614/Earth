# BookMap — Google Earth for Books

A cinematic, minimalist frontend that presents books on a 3D globe by author birthplace.

## Phase 1 (Current)

- Full-screen 3D rotating Earth globe
- Draggable rotation, scroll to zoom
- Auto-rotate when idle
- Book covers as collaged tiles on the globe (no pins)
- Collapsible sidebar with Add Book + collection strip
- Right-side detail card when a book is clicked
- Mocked sample data only — no API, auth, or database

## Run

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173)

## Tech

- React + TypeScript + Vite
- React Three Fiber + Drei + Three.js for WebGL globe
