import { render } from 'preact';
import { App } from './ui/App';
import './ui/styles.css';
import './ui/fest.css';
import './ui/trip/trip.css';
import './ui/jjirit.css';
import { registerSw } from './pwa/register';
import { applyLayout } from './ui/layout';

applyLayout();

render(<App />, document.getElementById('app')!);
registerSw();
