import AsyncStorage from '@react-native-async-storage/async-storage';
import { CLAVE_USUARIO_ACTUAL } from './agendaCompartida';
import { api } from '../api/client';
import { rutinaCatalogoParaCliente } from './rutinasPredeterminadas';

// Claves compartidas para que la biblioteca, la edición y las asignaciones lean los mismos datos.
export const CLAVE_RUTINAS = 'ptrainer_rutinas_coach';
export const CLAVE_EJERCICIOS = 'ptrainer_ejercicios_coach';
export const CLAVE_ASIGNACIONES = 'ptrainer_asignaciones_rutinas';
export const CLAVE_SELECCION_PENDIENTE = 'ptrainer_rutinas_seleccion_pendiente';
export const CLAVE_RUTINAS_COMPRADAS = 'ptrainer_rutinas_compradas';
// Versiones de rutinas editadas para un cliente en particular: { [clienteId]: { [rutinaId]: rutina } }.
export const CLAVE_RUTINAS_POR_CLIENTE = 'ptrainer_rutinas_por_cliente';
// Último plan de nutrición que el coach le asignó a cada cliente, para poder editarlo después.
export const CLAVE_NUTRICION_POR_CLIENTE = 'ptrainer_nutricion_por_cliente';

// Publica en Mongo los ejercicios heredados del dispositivo y conserva localmente los que no pudieron sincronizarse.
export async function migrarEjerciciosLocalesAMongo(ejerciciosLocales = [], ejerciciosMongo = []) {
  const idsMongo = new Set(ejerciciosMongo.map((item) => String(item.id || item.idEjercicio || '')).filter(Boolean));
  const idsVistos = new Set();
  const candidatos = [];
  const pendientesSinId = [];

  for (const local of Array.isArray(ejerciciosLocales) ? ejerciciosLocales : []) {
    const id = String(local?.id || local?.idEjercicio || '').trim();
    // Un registro marcado como global ya estuvo en Mongo; no se resucita si alguien lo borró allí.
    if (!local || local.soloLocal === false || (id && idsMongo.has(id))) continue;
    if (!id || idsVistos.has(id)) {
      if (!id) pendientesSinId.push({ ...local, soloLocal: true });
      continue;
    }
    idsVistos.add(id);
    candidatos.push({ local, id });
  }

  const resultados = await Promise.all(candidatos.map(async ({ local, id }) => {
    try {
      const respuesta = await api('/ejercicios/', {
        method: 'POST',
        body: {
          idEjercicio: id,
          nombreEjercicio: local.nombre || local.nombreEjercicio || '',
          grupo: local.grupo || '',
          equipo: local.equipo || 'Sin equipamiento',
          descripcion: local.descripcion || '',
          videoTutorial: local.videoTutorial || local.video || '',
        },
      });
      return respuesta?.ejercicio ? { ejercicio: respuesta.ejercicio } : { local };
    } catch {
      return { local };
    }
  }));

  const globalesActualizados = [...ejerciciosMongo];
  const idsActualizados = new Set(idsMongo);
  const localesPendientes = [...pendientesSinId];
  for (const resultado of resultados) {
    if (resultado.ejercicio) {
      const id = String(resultado.ejercicio.id || resultado.ejercicio.idEjercicio || '');
      if (id && !idsActualizados.has(id)) {
        globalesActualizados.push(resultado.ejercicio);
        idsActualizados.add(id);
      }
    } else if (resultado.local) {
      localesPendientes.push({ ...resultado.local, soloLocal: true });
    }
  }

  return { ejerciciosMongo: globalesActualizados, localesPendientes };
}

// Normaliza el correo para que cada cuenta tenga su propia lista de rutinas compradas.
function normalizarCorreoCompras(correo) {
  return String(correo || '').trim().toLowerCase();
}

// Si la pantalla no recibe el correo por propiedades, lo recupera de la sesión local activa.
async function correoUsuarioActivo(correo) {
  const correoRecibido = normalizarCorreoCompras(correo);
  if (correoRecibido) return correoRecibido;

  try {
    const guardado = await AsyncStorage.getItem(CLAVE_USUARIO_ACTUAL);
    const usuario = JSON.parse(guardado || '{}');
    return normalizarCorreoCompras(usuario.correo || usuario.email);
  } catch (error) {
    return '';
  }
}

// Devuelve la clave local de compras que corresponde exclusivamente a una cuenta.
export function claveRutinasCompradasParaCorreo(correo) {
  const correoNormalizado = normalizarCorreoCompras(correo);
  return correoNormalizado ? `${CLAVE_RUTINAS_COMPRADAS}:${correoNormalizado}` : null;
}

// Lee las rutinas compradas por una cuenta, sin compartirlas con otros perfiles del dispositivo.
export async function leerRutinasCompradas(correo) {
  const correoCuenta = await correoUsuarioActivo(correo);
  const clave = claveRutinasCompradasParaCorreo(correoCuenta);
  if (!clave) return [];

  let locales = [];
  try {
    const guardadas = await AsyncStorage.getItem(clave);
    const ids = guardadas ? JSON.parse(guardadas) : [];
    locales = Array.isArray(ids) ? ids.map(String) : [];
  } catch (error) {
    locales = [];
  }

  // El servidor es la fuente de verdad. Antes, las compras guardadas solo en el teléfono se
  // mandaban al servidor como compras nuevas (cualquiera podía agregarse rutinas así).
  // La copia local solo se usa cuando no hay conexión.
  try {
    const respuesta = await api('/rutinas/compradas/');
    const servidor = Array.isArray(respuesta?.rutinasCompradas) ? respuesta.rutinasCompradas.map(String) : [];
    await AsyncStorage.setItem(clave, JSON.stringify(servidor)).catch(() => {});
    return servidor;
  } catch (error) {
    return locales;
  }
}

// Guarda una rutina comprada y evita duplicar su identificador en la cuenta actual.
export async function guardarRutinaComprada(correo, rutinaId, rutina = {}) {
  const correoCuenta = await correoUsuarioActivo(correo);
  const clave = claveRutinasCompradasParaCorreo(correoCuenta);
  if (!clave) throw new Error('No se encontró el correo de la cuenta activa.');

  const compras = await leerRutinasCompradas(correoCuenta);
  const id = String(rutinaId);
  // El nivel y el enfoque aprovechan los campos que ya existen en la rutina guardada del alumno.
  const nivelTexto = String(rutina.nivel || '').toLocaleLowerCase('es-CL');
  const nivel = ['inicial', 'principiante', 'basico', 'básico'].includes(nivelTexto)
    ? 'Basico'
    : nivelTexto === 'intermedio'
      ? 'Intermedio'
      : ['avanzado', 'advanced'].includes(nivelTexto)
        ? 'Avanzado'
        : '';
  const respuesta = await api('/rutinas/compradas/', {
    method: 'POST',
    body: { rutina_id: id, nivel, split: rutina.enfoqueRutina || rutina.frecuencia || '' },
  });
  const delServidor = Array.isArray(respuesta?.rutinasCompradas) ? respuesta.rutinasCompradas.map(String) : null;
  const actualizadas = delServidor || (compras.includes(id) ? compras : [...compras, id]);
  await AsyncStorage.setItem(clave, JSON.stringify(actualizadas));
  return actualizadas;
}

// Precio único de cada rutina individual en el catálogo.
export const PRECIO_RUTINA = 10000;

// El catálogo de compra se alimenta solo de las rutinas predeterminadas que Admin guarda en Mongo.
export async function leerCatalogoRutinas() {
  const respuesta = await api('/rutinas-predeterminadas/');
  const lista = Array.isArray(respuesta) ? respuesta : respuesta?.rutinas;
  return Array.isArray(lista) ? lista.map(rutinaCatalogoParaCliente) : [];
}
