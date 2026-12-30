type J = Record<string, unknown>;

const UNSUPPORTED = new Set([
  '$schema', 'default', 'minLength', 'maxLength', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum',
  'minItems', 'maxItems', 'pattern', 'format', 'propertyNames', 'multipleOf', 'uniqueItems',
]);

const LIMITES: [string, string][] = [
  ['minLength', 'mínimo de caracteres'], ['maxLength', 'máximo de caracteres'], ['minimum', 'mínimo'], ['maximum', 'máximo'],
  ['minItems', 'mínimo de elementos'], ['maxItems', 'máximo de elementos'],
];

/**
 * Subconjunto estricto de OpenAI: todo `required`, los opcionales como nullable y `additionalProperties: false`.
 * Los límites no se admiten como reglas, así que van escritos en `description` para que la IA los respete;
 * los comprueba siempre Zod sobre la respuesta.
 */
export function strictify(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strictify);
  if (!node || typeof node !== 'object') return node;
  const source = node as J;
  const out: J = {};
  for (const [key, value] of Object.entries(source)) {
    if (UNSUPPORTED.has(key) || key === 'properties' || key === 'required' || key === 'additionalProperties') continue;
    if (key === 'oneOf') out.anyOf = strictify(value);
    else if (key === 'const') out.enum = [value];
    else out[key] = strictify(value);
  }
  const limites = LIMITES.flatMap(([key, label]) => {
    const value = source[key];
    // Los topes de entero seguro que añade Zod no dicen nada.
    return typeof value === 'number' && Math.abs(value) < 1e9 && !(key.startsWith('min') && key !== 'minimum' && value <= 1) ? [`${label} ${value}`] : [];
  });
  if (limites.length) out.description = [source.description, limites.join(', ')].filter(Boolean).join('. ');
  if (source.type === 'object') {
    const required = new Set((source.required as string[] | undefined) ?? []);
    const properties = Object.fromEntries(
      Object.entries((source.properties as J | undefined) ?? {}).map(([name, sub]) => {
        const schema = strictify(sub);
        return [name, required.has(name) ? schema : { anyOf: [schema, { type: 'null' }] }];
      }),
    );
    Object.assign(out, { properties, required: Object.keys(properties), additionalProperties: false });
  }
  return out;
}

/** Quita los `null` con los que el modo estricto representa los opcionales. */
export function dropNulls(value: unknown, depth = 0): unknown {
  if (depth > 24) return undefined;
  if (Array.isArray(value)) return value.map((v) => dropNulls(v, depth + 1));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, v]) => v !== null)
      .map(([k, v]) => [k, dropNulls(v, depth + 1)]),
  );
}
