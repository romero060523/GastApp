// Express 4 no reenvía el rechazo de un handler async al middleware de error:
// este wrapper hace el .catch(next) para que todos terminen en el {error} 500.
export const ah = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
