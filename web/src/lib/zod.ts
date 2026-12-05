import { z } from 'zod';

// Zod compila validadores con `new Function` si puede; la CSP lo prohíbe, así que se desactiva.
z.config({ jitless: true });

export { z };
