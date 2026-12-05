/** Error con mensaje apto para mostrar al usuario (nunca incluir secretos). */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
