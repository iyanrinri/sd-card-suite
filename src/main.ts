import { API_URL } from './config';
import { initAppGuard } from './app-guard';

// Expose API_URL globally for app-core and future API integration
(window as unknown as { __API_URL__: string }).__API_URL__ = API_URL;

initAppGuard();

import './app-core.js';
