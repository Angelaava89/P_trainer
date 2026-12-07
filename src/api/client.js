import Constants from 'expo-constants';
import { Platform } from 'react-native';

// La compilación usa la URL pública indicada en EXPO_PUBLIC_API_URL.
// En desarrollo local, si falta, Expo proporciona la IP del PC o la dirección del emulador.

function urlBase() {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL.replace(/\/+$/, '');
  }
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (__DEV__ && host) {
    return 'http://' + host + ':8000';
  }
  if (__DEV__) {
    return Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://localhost:8000';
  }
  return '';
}

export const API_URL = urlBase();

// El token de sesión que devuelve Django al registrarse o iniciar sesión
let token = null;

// Clave de AsyncStorage donde AuthContext guarda { token, usuario } para no perder
// la sesión al cerrar y volver a abrir la app.
export const CLAVE_SESION = 'ptrainer_sesion';

export function setToken(nuevoToken) {
  token = nuevoToken;
}

// AuthContext registra aquí cómo cerrar la sesión; se llama cuando Django responde 401
// (token vencido o cuenta eliminada) o cuando el panel admin cierra sesión.
let alCerrarSesion = null;

export function registrarCierreSesion(funcion) {
  alCerrarSesion = funcion;
}

export function notificarCierreSesion() {
  if (alCerrarSesion) alCerrarSesion();
}

// Mensajes que ve el usuario cuando el servidor no está disponible. No incluyen la IP
// ni la dirección del servidor: eso solo se muestra en la consola mientras se desarrolla.
export const MENSAJE_SIN_CONEXION = 'Se ha caído el sistema o no hay conexión. Intenta nuevamente más tarde.';
export const MENSAJE_SISTEMA_CAIDO = 'El sistema no está disponible en este momento (puede estar en mantención). Intenta nuevamente más tarde.';

// Error para cuando fetch ni siquiera llega al servidor (Django apagado, sin internet o 15 s sin respuesta).
export function errorSinConexion(motivo) {
  if (__DEV__) console.warn(`No se pudo conectar con ${API_URL}:`, motivo?.message || motivo);
  const error = new Error(MENSAJE_SIN_CONEXION);
  error.status = 0;
  return error;
}

// Error para una respuesta del servidor que no es 2xx. Si es un 5xx o no viene en JSON
// (por ejemplo una página HTML de Render o de Django), se muestra el mensaje genérico.
export function errorDeRespuesta(respuesta, datos) {
  const caido = respuesta.status >= 500 || !datos;
  const error = new Error(caido ? MENSAJE_SISTEMA_CAIDO : mensajeDeError(datos));
  error.status = respuesta.status;
  return error;
}

// Django manda { detail: "..." } o { campo: ["..."] } — de ahí sale el texto para mostrar
function mensajeDeError(datos) {
  if (!datos) return 'El servidor respondió con un error.';
  if (typeof datos.detail === 'string') return datos.detail;
  if (typeof datos.mensaje === 'string') return datos.mensaje;
  // Busca el primer texto aunque venga anidado y antepone el campo:
  // { datos: { altura: ["Este campo es requerido."] } } -> "datos › altura: Este campo es requerido."
  const ruta = [];
  let valor = datos;
  while (valor && typeof valor === 'object') {
    if (Array.isArray(valor)) {
      valor = valor[0];
    } else {
      const [campo, siguiente] = Object.entries(valor)[0] ?? [];
      if (campo && campo !== 'non_field_errors') ruta.push(campo);
      valor = siguiente;
    }
  }
  if (!valor) return 'El servidor respondió con un error.';
  return ruta.length ? `${ruta.join(' › ')}: ${valor}` : String(valor);
}

// Uso: await api('/peso/')  ·  await api('/peso/', { method: 'POST', body: { kg: 77.2 } })
export async function api(ruta, { method = 'GET', body } = {}) {
  if (!API_URL) {
    throw new Error('La conexión con el servidor no está configurada para esta compilación.');
  }

  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  // si el servidor no contesta en 15 s se corta, para que la pantalla no quede colgada
  const controller = new AbortController();
  const temporizador = setTimeout(() => controller.abort(), 15000);

  let respuesta;
  try {
    respuesta = await fetch(`${API_URL}/api${ruta}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (fallo) {
    throw errorSinConexion(fallo);
  } finally {
    clearTimeout(temporizador);
  }

  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    // Token vencido o inválido: se cierra la sesión guardada (el login devuelve 401 por
    // contraseña incorrecta, así que ahí no se cierra nada).
    if (respuesta.status === 401 && token && ruta !== '/login/') notificarCierreSesion();
    throw errorDeRespuesta(respuesta, datos);
  }
  return datos;
}
