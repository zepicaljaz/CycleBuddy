import './styles.css';
import { showPlayBoot } from './game/playBoot';

const path = location.pathname.replace(/\/+$/, '') || '/';
const play = path === '/play' || path.startsWith('/play/');
const training = path === '/training-plans' || path.startsWith('/training-plans/');
const pricing = path === '/pricing';
const career = path === '/career';
const analytics = path === '/analytics';
/** The legal pages (src/site/legal.ts): /terms, /privacy, /cookies, /refunds, /safety, /credits. */
const LEGAL = ['/terms', '/privacy', '/cookies', '/refunds', '/safety', '/credits'];

if (play) showPlayBoot();

if (play) {
  const { startGame } = await import('./game/boot');
  await startGame();
} else if (LEGAL.includes(path)) {
  const [{ startSite }, { legalPage }] = await Promise.all([import('./site/home'), import('./site/legal')]);
  await startSite('legal', legalPage(path.slice(1)));
} else {
  const { startSite } = await import('./site/home');
  await startSite(training ? 'training' : pricing ? 'pricing' : career ? 'career' : analytics ? 'analytics' : 'home');
}
