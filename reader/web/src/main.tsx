import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { loadCache, cached, rejected, rejectCache } from './cache';
import './index.css';
import './site.css';
import './reader.css';
import './navigation.css';
import './edition.css';
import './archive.css';

history.scrollRestoration = 'manual';
async function openReader() {
  await loadCache();
  // Search, authors and boards are derived once from the same snapshot.
  try {
    const {default: App} = await import('./App');
    createRoot(document.getElementById('root')!).render(<BrowserRouter><App /></BrowserRouter>);
  } catch (err) {
    if (cached.revision && !rejected) {
      rejectCache();
      if (sessionStorage.getItem('bad-catalog') === cached.revision) return location.reload();
    }
    throw err;
  }
}
void openReader();
