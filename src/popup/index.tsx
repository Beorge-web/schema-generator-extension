import { render } from 'preact';
import { App } from './components';

if (import.meta.env.DEV) document.documentElement.classList.add('development');

render(<App />, document.getElementById('app')!);
