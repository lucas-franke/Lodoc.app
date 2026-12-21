// The service worker's sync (built on its own by vite.sw.config.ts, loaded by sw.js with importScripts)
import { backgroundRound } from './background'

;(self as unknown as { lodocBackgroundRound: typeof backgroundRound }).lodocBackgroundRound = backgroundRound
