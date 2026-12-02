import { createServerApp } from './app';
import { LocalJsonStore } from './store';

const port = Number(process.env.PORT ?? 3001);
const store = new LocalJsonStore();
const app = createServerApp(store);

app.listen(port, () => {
  console.log(`[LinkStory] Server locale persistente attivo su http://localhost:${port}`);
});
