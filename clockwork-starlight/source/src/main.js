import { Input } from './core/input.js';
import { AudioEngine } from './core/audio.js';
import { Game } from './game/game.js';

const canvas = document.getElementById('screen');
const input = new Input();
const audio = new AudioEngine();
const game = new Game(canvas, input, audio);
input.bindTouch(document.getElementById('touch'));
window.__game = game;

const kick = () => { audio.init(); };
window.addEventListener('pointerdown', kick, { once: true });
window.addEventListener('keydown', kick, { once: true });