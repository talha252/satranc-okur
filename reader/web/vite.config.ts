import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react-swc';
import { copyFileSync, rmSync } from 'node:fs';
import path from 'node:path';

// Archive integration is opt-in and tested against a simulated bridge in its own
// output directory. Exclude the transport itself from both reader distributions.
function readerFeatures(mode: string): Plugin {
  return {
    name: 'reader-features', enforce: 'pre',
    load(id) {
      if ((mode !== 'archive' && /\/src\/(Archive|DatabaseSearch|OfflineStorage)\.tsx$/.test(id)) ||
          (mode === 'portable' && id.endsWith('/src/Updates.tsx'))) return `
        const none=()=>null;
        export {none as default, none as Updates, none as SyncIcon, none as DatabaseBoard, none as ArchiveList, none as useArticleGames};
      `;
    },
    writeBundle({dir}) {
      if (!dir || mode === 'portable') return;
      // The original portrait remains a reference asset for the editorial renderer.
      rmSync(path.resolve(dir,'images/selim-palavan.jpg'),{force:true});
      copyFileSync(path.resolve(__dirname,'../../media/palavan/Tokatliyan.jpg'),path.resolve(dir,'images/Tokatliyan.jpg'));
      if (mode !== 'archive') rmSync(path.resolve(dir,'archive-players.json'),{force:true});
    }
  };
}

export default defineConfig(({mode}) => ({
  plugins: [react(), readerFeatures(mode)],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  build: { target: 'chrome105', chunkSizeWarningLimit: 1200 },
}));
