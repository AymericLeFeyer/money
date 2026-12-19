// Démarrage : la base, l'API, l'écoute.
import { db } from './db.ts';
import { createServer } from './app.ts';
import { PORT, HOST, DATA_DIR, moneyToken } from './config.ts';
import './routes.ts';

const server = createServer();
server.listen(PORT, HOST, () => {
  console.log(`\n  Money → http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}\n  Données : ${DATA_DIR}\n`);
  if (!moneyToken()) console.warn('  MONEY_TOKEN absent ou trop court (24 caractères au moins) : les routes du QG répondent 503.\n');
});

function shutdown() {
  server.close();
  server.closeAllConnections?.();
  try { db.close(); } catch { /* déjà fermée */ }
  process.exit(0);
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
if (process.connected) process.once('disconnect', shutdown);
