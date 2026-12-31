import path from 'node:path';

/** Where Guiderr keeps its data: `data` in the install folder unless GUIDERR_DATA_DIR says otherwise (the Windows service). */
export const DATA_DIR = path.resolve((process.env.GUIDERR_DATA_DIR || '').trim() || 'data');
