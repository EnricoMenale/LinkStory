import { createServerApp } from './app';
import { LocalJsonStore } from './store';

const port = Number(process.env.PORT ?? 3001);
const customDbPath = process.env.LINKSTORY_DB_PATH?.trim() || undefined;
const store = new LocalJsonStore(customDbPath);
const app = createServerApp(store);

app.listen(port, () => {
  console.log(
    `[LinkStory] Server locale attivo su http://localhost:${port}${
      customDbPath ? ` (DB: ${customDbPath})` : ''
    }`
  );
});
