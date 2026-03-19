import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    /** true = localhost / 127.0.0.1 / 同一LANのIP のどれでもアクセス可（接続できないときの切り分けに便利） */
    host: true,
    open: true,
    /** 5173 が他で使われていたら 5174… と自動で空きポートを使う */
    strictPort: false,
  },
});
