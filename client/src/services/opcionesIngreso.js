// Lo que se le pide a cada inicio de sesión nativo.
// Google va SIN «scopes»: el nombre, el correo y la foto ya vienen por defecto. En Android, pedirlos hace que
// el complemento rechace el ingreso («You CANNOT use scopes without modifying the main activity»), y así
// nadie pudo entrar en la versión 1.0.481.
export const opcionesIngreso = (proveedor) =>
  proveedor === 'apple' ? { provider: 'apple', options: { scopes: ['email', 'name'] } } : { provider: 'google', options: {} }
