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
          { id: 'diente', partes: [
            caja(-5, 6, -3, 10, 7, 6, 'blanco'), caja(-4, 13, -2, 3, 1, 4, 'blanco', { espejo: 'x' }),
            caja(-5, 0, -2, 3, 6, 4, 'blanco', { espejo: 'x' }), caja(-2, 9, 3, 1, 1, 1, 'negro', { espejo: 'x' }), caja(-1, 7, 3, 2, 1, 1, 'rojo'),
          ] },
          { id: 'foco', partes: [cil(0, 0, 0, 3, 1, 'gris_oscuro'), cil(0, 1, 0, 1, 22, 'metal'), caja(-1, 22, 0, 2, 1, 6, 'metal'), caja(-3, 20, 4, 6, 2, 4, 'blanco'), caja(-2, 19, 5, 4, 1, 2, 'amarillo')] },
        ],
        objetos: [
          { id: 'sillon1', modelo: 'sillon', x: -4, z: -4, giro: 25 },
          { id: 'foco1', modelo: 'foco', x: -14, z: -6 },
          { id: 'dentista', modelo: 'persona', x: 9, z: 0, giro: -20, pose: 'saluda', color: 'blanco', color2: 'acento' },
          { id: 'diente1', modelo: 'diente', x: -13, z: 7, giro: 20, animaciones: [{ tipo: 'saltar', desde: 0.15 }] },
          { id: 'aviso', modelo: 'panel', x: 6, z: -8, y: 22, flota: true, giro: -8, escala: 1.2, lineas: ['Revisión', 'jueves 10:00'], animaciones: [{ tipo: 'aparecer', desde: 0.2 }] },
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
            caja(-8, 0, -5, 16, 5, 10, 'madera_oscura'), caja(-8, 5, -5, 16, 12, 10, 'terracota'),
            caja(-5, 7, 5, 10, 7, 1, 'negro'), caja(-4, 7, 6, 8, 2, 1, 'amarillo'), caja(-3, 9, 6, 2, 2, 1, 'rojo', { espejo: 'x' }),
            caja(-9, 17, -6, 18, 2, 12, 'arena'), cil(4, 19, -1, 2, 8, 'gris_oscuro'),
          ] },
          { id: 'pan', partes: [caja(-3, 0, -2, 6, 3, 4, 'dorado'), caja(-2, 3, -1, 4, 1, 3, 'dorado'), caja(-2, 3, 1, 1, 1, 1, 'madera', { repetir: { veces: 3, paso: { x: 2, y: 0, z: 0 } } })] },
          { id: 'cesta', partes: [caja(-5, 0, -3, 10, 4, 6, 'madera'), cil(-3, 4, 0, 1, 7, 'dorado', { repetir: { veces: 4, paso: { x: 2, y: 0, z: 0 } } })] },
        ],
        objetos: [
          { id: 'horno1', modelo: 'horno', x: -9, z: -8, giro: 15 },
          { id: 'barra', modelo: 'mostrador', x: 6, z: 3 },
          { id: 'pan1', modelo: 'pan', x: 1, z: 3, sobre: 'barra', animaciones: [{ tipo: 'aparecer', desde: 0.15 }] },
          { id: 'cesta1', modelo: 'cesta', x: 11, z: 3, sobre: 'barra' },
          { id: 'panadero', modelo: 'persona', x: 7, z: -7, pose: 'brazos_arriba', color: 'blanco', color2: 'madera_oscura' },
          { id: 'pedido', modelo: 'movil', x: -14, z: 8, giro: 22, escala: 0.8, lineas: ['2 hogazas', '9:00 h', 'Listo'] },
        ],
        camara: [{ desde: 0, mirar: [], giro: 8, altura: 20 }],
        luces: { acentos: [{ objeto: 'horno1', color: 'amarillo' }] },
        etiquetas: [{ texto: 'Horno propio', objeto: 'horno1', color: 'terracota', desde: 0.25 }, { texto: 'Pedido confirmado', objeto: 'pedido', color: 'bueno', desde: 0.5 }],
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
          { id: 'rack1', modelo: 'rack', x: -12, z: -12, giro: 12 },
          { id: 'furgo', modelo: 'furgoneta', x: 13, z: -7, giro: -20 },
          { id: 'cinta1', modelo: 'cinta', x: -3, z: 5 },
          { id: 'paquete', modelo: 'caja', x: -12, z: 5, sobre: 'cinta1', animaciones: [{ tipo: 'mover', desde: 0.1, hacia: { x: 6, z: 5 } }] },
          { id: 'mozo', modelo: 'persona', x: 18, z: 4, giro: -30, pose: 'senala', color: 'amarillo' },
          { id: 'luz', modelo: 'baliza', x: -17, z: 8 },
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
          { id: 'cinta1', modelo: 'cintacorrer', x: -14, z: -6, giro: 40 },
          { id: 'atleta', modelo: 'persona', x: 1, z: -3, pose: 'brazos_arriba', color: 'rojo', color2: 'negro', animaciones: [{ tipo: 'saltar', desde: 0.2 }] },
          { id: 'pesas', modelo: 'pesa', x: -5, z: 10, giro: 8 },
          { id: 'balon1', modelo: 'balon', x: -22, z: -1 },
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
          { id: 'casa1', modelo: 'casa', x: -11, z: -10, giro: 18 },
          { id: 'bloque', modelo: 'edificio', x: 11, z: -12, plantas: 5, giro: -14, color: 'arena', color2: 'terracota' },
          { id: 'venta', modelo: 'cartel', x: -17, z: 4, giro: 15 },
          { id: 'llave1', modelo: 'llave', x: -6, z: 8, animaciones: [{ tipo: 'latir', desde: 0.3 }] },
          { id: 'contrato', modelo: 'documento', x: 8, z: 3, giro: -12, lineas: ['Contrato', 'Cargas', 'Gastos'] },
          { id: 'revisor', modelo: 'persona', x: 18, z: -2, giro: -30, pose: 'pensando', color: 'madera_oscura' },
          { id: 'lupa1', modelo: 'lupa', x: 17, z: 8, y: 2, flota: true, animaciones: [{ tipo: 'flotar' }] },
        ],
        camara: [{ desde: 0, mirar: [], giro: 10, altura: 22 }],
        etiquetas: [{ texto: 'Cargas al día', objeto: 'contrato', color: 'terracota', desde: 0.25 }, { texto: 'Llaves seguras', objeto: 'llave1', color: 'dorado', desde: 0.5 }],
      },
    }],
  },
};
