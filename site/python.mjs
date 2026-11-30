import fs from 'node:fs';

const candidates = ['.venv/Scripts/python.exe', '.venv/bin/python'];
export const python = process.env.WHITE_INK_PYTHON || candidates.find(file => fs.existsSync(file)) || 'python';
export const pythonEnv = { ...process.env, PYTHONUTF8: '1' };
