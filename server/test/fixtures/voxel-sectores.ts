// Cinco respuestas SIMULADAS, escritas a mano con el formato que devuelve la IA. Prueban el esquema, la validación
// y el render; no dicen nada sobre la calidad de lo que genere un modelo real.
const caja = (x: number, y: number, z: number, w: number, h: number, d: number, color: string, extra: object = {}) => ({
  tipo: 'caja', pos: { x, y, z }, tam: { x: w, y: h, z: d }, color, ...extra,
});
const cil = (x: number, y: number, z: number, radio: number, alto: number, color: string, extra: object = {}) => ({
  tipo: 'cilindro', pos: { x, y, z }, radio, alto, color, ...extra,
});
const esf = (x: number, y: number, z: number, radio: number, color: string, extra: object = {}) => ({ tipo: 'esfera', pos: { x, y, z }, radio, color, ...extra });

export const SECTORES = {
  dentista: {
    encargo: 'Vídeo para una clínica dental: recordatorios de revisión para que no se olviden las citas',
    titulo: 'Tu revisión, a tiempo',
    escenas: [{
      titular: 'Que no se olvide la revisión', destacadas: ['revisión'], etiqueta: 'Clínica dental', narracion: 'tu revisión dental sin olvidos', duracionS: 5,
      escena: {
        modelos: [
          { id: 'sillon', partes: [
            cil(0, 0, 0, 4, 1, 'gris'), cil(0, 1, 0, 2, 4, 'metal'), caja(-4, 5, -4, 8, 2, 11, 'acento'),
            caja(-4, 7, -6, 8, 8, 2, 'acento'), caja(-4, 5, -6, 8, 2, 2, 'acento'), caja(-3, 15, -6, 6, 3, 2, 'acento2'),
            caja(-5, 7, -2, 1, 2, 6, 'metal', { espejo: 'x' }), caja(-3, 5, 7, 6, 1, 3, 'gris'),
          ] },
          // Rótulo de la clínica: una muela sobre un poste.
          { id: 'diente', partes: [
            caja(-4, 0, -2, 8, 1, 4, 'gris_oscuro'), caja(-1, 1, -1, 2, 8, 2, 'metal'), caja(-4, 9, -1, 8, 1, 2, 'metal'),
            caja(-6, 17, -1, 12, 5, 2, 'blanco'), caja(-7, 18, -1, 1, 3, 2, 'blanco', { espejo: 'x' }), caja(-5, 22, -1, 4, 2, 2, 'blanco', { espejo: 'x' }),
            caja(-5, 13, -1, 4, 4, 2, 'blanco', { espejo: 'x' }), caja(-4, 9, -1, 2, 4, 2, 'blanco', { espejo: 'x' }), caja(-1, 15, -1, 2, 2, 2, 'blanco'),
            caja(-5, 19, 1, 1, 2, 1, 'acento2'),
          ] },
          { id: 'foco', partes: [cil(0, 0, 0, 3, 1, 'gris_oscuro'), cil(0, 1, 0, 1, 22, 'metal'), caja(-1, 22, 0, 2, 1, 6, 'metal'), caja(-3, 20, 4, 6, 2, 4, 'blanco'), caja(-2, 19, 5, 4, 1, 2, 'amarillo')] },
        ],
        objetos: [
          { id: 'sillon1', modelo: 'sillon', x: -4, z: -4, giro: 25 },
          { id: 'foco1', modelo: 'foco', x: -15, z: -8 },
          { id: 'dentista', modelo: 'persona', x: 7, z: 5, giro: -20, pose: 'saluda', color: 'blanco', color2: 'acento' },
          { id: 'diente1', modelo: 'diente', x: 17, z: -4, giro: -10, animaciones: [{ tipo: 'latir', desde: 0.15 }] },
          { id: 'aviso', modelo: 'panel', x: -2, z: -10, y: 24, flota: true, giro: -8, escala: 1.2, lineas: ['Revisión', 'jueves 10:00'], animaciones: [{ tipo: 'aparecer', desde: 0.2 }] },
        ],
        camara: [{ desde: 0, mirar: [], giro: 14, altura: 16 }],
        etiquetas: [{ texto: 'Aviso automático', objeto: 'aviso', color: 'acento', desde: 0.35 }, { texto: 'Sin llamadas', objeto: 'diente1', color: 'bueno', desde: 0.5 }],
      },
    }],
  },
  panaderia: {
    encargo: 'Anuncio para una panadería de barrio: pan recién hecho y pedidos para recoger',
    titulo: 'Pan recién hecho',
    escenas: [{
      titular: 'Pide hoy, recoge mañana', destacadas: ['recoge'], etiqueta: 'Panadería', narracion: 'pide hoy y recoge mañana', duracionS: 5,
      escena: {
        modelos: [
          { id: 'horno', partes: [
            caja(-8, 0, -5, 16, 6, 10, 'gris'), caja(-8, 6, -5, 16, 6, 10, 'terracota'), caja(-7, 12, -5, 14, 2, 10, 'terracota'),
            caja(-5, 14, -4, 10, 2, 8, 'terracota'), caja(-3, 16, -3, 6, 1, 6, 'terracota'),
            caja(-4, 6, 5, 8, 4, 1, 'negro'), caja(-3, 10, 5, 6, 1, 1, 'negro'), caja(-3, 6, 6, 6, 1, 1, 'amarillo'), caja(-2, 7, 6, 1, 2, 1, 'rojo', { repetir: { veces: 2, paso: { x: 3, y: 0, z: 0 } } }),
            cil(4, 15, -2, 2, 8, 'gris_oscuro'),
          ] },
          { id: 'hogaza', partes: [
            caja(-4, 0, -3, 8, 2, 5, 'madera'), caja(-3, 2, -3, 6, 2, 5, 'madera'), caja(-2, 4, -2, 4, 1, 3, 'madera'),
            caja(-2, 4, -2, 1, 1, 3, 'arena', { repetir: { veces: 2, paso: { x: 3, y: 0, z: 0 } } }),
          ] },
          { id: 'baguettes', partes: [
            caja(-5, 0, -3, 10, 5, 6, 'madera_oscura'),
            { tipo: 'grupo', pos: { x: -4, y: 5, z: -1 }, partes: [caja(0, 0, 0, 2, 8, 2, 'dorado'), caja(0, 8, 0, 2, 1, 2, 'arena'), caja(0, 3, 1, 2, 1, 1, 'arena'), caja(0, 6, 1, 2, 1, 1, 'arena')], repetir: { veces: 3, paso: { x: 3, y: 0, z: 0 } } },
          ] },
        ],
        objetos: [
          { id: 'horno1', modelo: 'horno', x: -11, z: -10, giro: 12 },
          { id: 'barra', modelo: 'mostrador', x: -5, z: 8 },
          { id: 'pan1', modelo: 'hogaza', x: -10, z: 8, sobre: 'barra', animaciones: [{ tipo: 'aparecer', desde: 0.15 }] },
          { id: 'pan2', modelo: 'hogaza', x: 0, z: 8, sobre: 'barra' },
          { id: 'cesta1', modelo: 'baguettes', x: 15, z: 8, giro: -10 },
          { id: 'panadero', modelo: 'persona', x: 8, z: -1, pose: 'saluda', color: 'blanco', color2: 'madera_oscura', escala: 1.2 },
          { id: 'pedido', modelo: 'panel', x: 10, z: -10, y: 24, flota: true, giro: -8, lineas: ['2 hogazas', 'a las 9:00'] },
        ],
        camara: [{ desde: 0, mirar: [], giro: 8, altura: 20 }],
        luces: { acentos: [{ objeto: 'horno1', color: 'amarillo' }] },
        etiquetas: [{ texto: 'Horno propio', objeto: 'horno1', color: 'terracota', desde: 0.25 }],
      },
    }],
  },
  logistica: {
    encargo: 'Vídeo para una empresa de reparto: seguimiento de paquetes desde el almacén',
    titulo: 'Del almacén a la puerta',
    escenas: [{
      titular: 'Sigue cada paquete', destacadas: ['paquete'], etiqueta: 'Reparto', narracion: 'sigue cada paquete en tiempo real', duracionS: 5,
      escena: {
        modelos: [
          { id: 'cinta', partes: [
            caja(-12, 0, -3, 1, 4, 1, 'gris_oscuro', { repetir: { veces: 5, paso: { x: 6, y: 0, z: 0 } }, espejo: 'z' }),
            caja(-13, 4, -3, 26, 1, 6, 'negro'), caja(-13, 5, -4, 26, 1, 1, 'amarillo', { espejo: 'z' }),
          ] },
          { id: 'baliza', partes: [cil(0, 0, 0, 3, 1, 'gris_oscuro'), cil(0, 1, 0, 1, 12, 'metal'), esf(0, 15, 0, 3, 'rojo')] },
          { id: 'rack', partes: [
            caja(-9, 0, -2, 1, 22, 4, 'acento'), caja(8, 0, -2, 1, 22, 4, 'acento'),
            { tipo: 'grupo', pos: { x: 0, y: 0, z: 0 }, partes: [caja(-9, 0, -2, 18, 1, 4, 'metal'), caja(-7, 1, -2, 5, 4, 4, 'madera'), caja(1, 1, -2, 6, 5, 4, 'arena')], repetir: { veces: 3, paso: { x: 0, y: 7, z: 0 } } },
          ] },
        ],
        objetos: [
          { id: 'rack1', modelo: 'rack', x: -11, z: -12, giro: 12 },
          { id: 'cinta1', modelo: 'cinta', x: -8, z: 0 },
          { id: 'paquete', modelo: 'caja', x: -17, z: 0, sobre: 'cinta1', animaciones: [{ tipo: 'mover', desde: 0.1, hacia: { x: 0, z: 0 } }] },
          { id: 'furgo', modelo: 'furgoneta', x: 11, z: 10, giro: -10, color: 'amarillo', color2: 'acento' },
          { id: 'mozo', modelo: 'persona', x: -10, z: 11, giro: 20, pose: 'senala', color: 'rojo' },
        ],
        camara: [{ desde: 0, mirar: [], giro: -16, altura: 22 }],
        conexiones: [{ de: 'cinta1', a: 'furgo', color: 'acento2', desde: 0.4 }],
        etiquetas: [{ texto: 'Almacén', objeto: 'rack1', color: 'acento', desde: 0.2 }, { texto: 'En reparto', objeto: 'furgo', color: 'bueno', desde: 0.55 }],
      },
    }],
  },
  gimnasio: {
    encargo: 'Reel para un gimnasio: reserva de clases desde el móvil',
    titulo: 'Reserva tu clase',
    escenas: [{
      titular: 'Tu clase en dos toques', destacadas: ['clase'], etiqueta: 'Gimnasio', narracion: 'reserva tu clase en dos toques', duracionS: 5,
      escena: {
        modelos: [
          { id: 'pesa', partes: [caja(-8, 4, -1, 16, 2, 2, 'metal'), caja(-10, 0, -5, 2, 10, 10, 'negro', { espejo: 'x' }), caja(-12, 2, -3, 2, 6, 6, 'acento', { espejo: 'x' })] },
          { id: 'cintacorrer', partes: [
            caja(-4, 0, -9, 8, 2, 18, 'gris_oscuro'), caja(-3, 2, -8, 6, 1, 16, 'negro'),
            caja(-5, 2, -9, 1, 12, 1, 'metal', { espejo: 'x' }), caja(-5, 13, -9, 10, 3, 2, 'acento'), caja(-5, 10, -8, 1, 1, 7, 'metal', { espejo: 'x' }),
          ] },
          { id: 'balon', partes: [esf(0, 5, 0, 5, 'rojo')] },
        ],
        objetos: [
          { id: 'cinta1', modelo: 'cintacorrer', x: -13, z: -2, giro: 55 },
          { id: 'atleta', modelo: 'persona', x: 1, z: -3, pose: 'brazos_arriba', color: 'rojo', color2: 'negro', animaciones: [{ tipo: 'saltar', desde: 0.2 }] },
          { id: 'pesas', modelo: 'pesa', x: 3, z: 13, giro: 8, escala: 0.7 },
          { id: 'balon1', modelo: 'balon', x: -18, z: 12, escala: 0.7 },
          { id: 'app', modelo: 'movil', x: 13, z: -5, giro: -18, escala: 1.2, lineas: ['Hoy 19:00', 'Spinning', '3 plazas', 'Reservar'] },
        ],
        camara: [{ desde: 0, mirar: [], giro: 6, altura: 16 }],
        luces: { acentos: [{ objeto: 'atleta', color: 'acento2' }] },
        etiquetas: [{ texto: 'Reserva al momento', objeto: 'app', color: 'acento', desde: 0.3 }],
      },
    }],
  },
  inmobiliaria: {
    encargo: 'Vídeo para una gestoría inmobiliaria: revisar contratos y costes antes de comprar casa',
    titulo: 'Antes de firmar',
    escenas: [{
      titular: 'Revisa antes de firmar', destacadas: ['firmar'], etiqueta: 'Compraventa', narracion: 'revisa todo antes de firmar', duracionS: 5,
      escena: {
        modelos: [
          { id: 'llave', partes: [
            caja(-4, 14, 0, 8, 2, 2, 'dorado'), caja(-4, 20, 0, 8, 2, 2, 'dorado'), caja(-4, 16, 0, 2, 4, 2, 'dorado', { espejo: 'x' }),
            caja(-1, 2, 0, 2, 12, 2, 'dorado'), caja(1, 2, 0, 3, 2, 2, 'dorado', { repetir: { veces: 2, paso: { x: 0, y: 4, z: 0 } } }), caja(-4, 0, -2, 8, 2, 6, 'madera_oscura'),
          ] },
          { id: 'cartel', partes: [caja(-1, 0, 0, 2, 8, 1, 'madera'), caja(-6, 8, 0, 12, 6, 1, 'rojo'), caja(-4, 10, 1, 8, 2, 1, 'blanco')] },
        ],
        objetos: [
          { id: 'casa1', modelo: 'casa', x: -12, z: -8, giro: 18 },
          { id: 'bloque', modelo: 'edificio', x: 9, z: -14, plantas: 5, giro: -14, color: 'arena', color2: 'terracota' },
          { id: 'venta', modelo: 'cartel', x: -19, z: 10, giro: 15 },
          { id: 'llave1', modelo: 'llave', x: -4, z: 11, escala: 0.7, animaciones: [{ tipo: 'latir', desde: 0.3 }] },
          { id: 'contrato', modelo: 'documento', x: 6, z: 7, giro: -12, lineas: ['Contrato', 'Cargas', 'Gastos'] },
          { id: 'revisor', modelo: 'persona', x: 18, z: 4, giro: -30, pose: 'pensando', color: 'madera_oscura' },
          { id: 'lupa1', modelo: 'lupa', x: 17, z: 13, y: 0, flota: true, animaciones: [{ tipo: 'flotar' }] },
        ],
        camara: [{ desde: 0, mirar: [], giro: 6, altura: 30 }],
        etiquetas: [{ texto: 'Cargas al día', objeto: 'contrato', color: 'terracota', desde: 0.25 }, { texto: 'Tu nueva casa', objeto: 'casa1', color: 'dorado', desde: 0.5 }],
      },
    }],
  },
};
