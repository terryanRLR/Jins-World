import { render } from 'preact';
import { App } from './ui/App';
import './ui/styles.css';
import { registerSw } from './pwa/register';

render(<App />, document.getElementById('app')!);
registerSw();
