// Local-only preview of the game client (no Reddit, no server).
// `npm run dev:local`, then open http://<your-pc-ip>:5173/game.html on a phone on the same Wi-Fi.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'src/client',
  plugins: [react()],
  server: { host: true, port: 5173 },
});
