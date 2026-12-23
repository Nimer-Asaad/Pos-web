import path from 'node:path';

import { createApp } from './app.ts';
import { connect, prepare } from './database.ts';

const pool = connect();
await prepare(pool);
const port = Number(process.env.PORT ?? 3000);
const server = createApp(pool, path.resolve(process.env.WEB_FOLDER ?? 'dist'), path.resolve(process.env.IMAGE_FOLDER ?? 'images')).listen(port, () => console.log(`Ready on port ${port}`));

process.on('SIGTERM', () => {
  server.close(() => void pool.end());
  // Open pages keep a connection to hear about changes; they come back by themselves.
  server.closeAllConnections();
});
