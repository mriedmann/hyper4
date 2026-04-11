import { App } from './ui/app.js';

const app = new App();

const sha = import.meta.env.VITE_COMMIT_SHA;
const date = import.meta.env.VITE_BUILD_DATE;
if (sha) {
  const footer = document.getElementById('version-footer')!;
  const short = sha.substring(0, 7);
  const dateStr = date ? new Date(date).toISOString().split('T')[0] : '';
  footer.textContent = `${dateStr} · ${short}`;
}
