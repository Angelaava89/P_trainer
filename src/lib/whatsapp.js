import { Alert, Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, CLAVE_SESION } from '../api/client';

// Número del personal trainer en formato internacional, solo dígitos y sin +.
// Se inyecta desde la configuración del entorno de compilación/publicación de Expo.
// Cuando entreguen el número real, agréguenlo allí (ej.: 56912345678).
const NUMERO_WHATSAPP_ENTRENADOR = process.env.EXPO_PUBLIC_WHATSAPP_ENTRENADOR || '';

async function obtenerNombreCliente() {
  try {
    const sesion = JSON.parse((await AsyncStorage.getItem(CLAVE_SESION)) || 'null');
    const usuario = sesion?.usuario || {};
    const nombre = String(usuario.nombre || usuario.nombre_completo || '').trim();
    if (nombre) return nombre.split(/\s+/)[0];

    const anterior = JSON.parse((await AsyncStorage.getItem('ptrainer_usuario_actual')) || 'null');
    return String(anterior?.nombre || ' ').trim().split(/\s+/)[0] || 'un cliente';
  } catch {
    return 'un cliente';
  }
}

async function abrirEnlaceWhatsApp(numero, mensaje) {
  const telefono = String(numero || '').replace(/\D/g, '');
  if (!telefono) {
    Alert.alert(
      'WhatsApp pendiente de configuración',
      'Falta configurar el número real del personal trainer en el entorno de publicación de Expo como EXPO_PUBLIC_WHATSAPP_ENTRENADOR.'
    );
    return;
  }

  const url = `https://wa.me/${telefono}?text=${encodeURIComponent(mensaje)}`;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('No se pudo abrir WhatsApp', 'Verifica tu conexión e inténtalo nuevamente.');
  }
}

// Motivos de la ventana "Contactar al personal trainer" (home.jsx).
// Cada mensaje se completa con el nombre del cliente antes de abrir el chat del entrenador.
export const MOTIVOS_CONTACTO = [
  {
    clave: 'presencial',
    titulo: 'Clase presencial',
    mensaje: (nombre) => `Hola, soy ${nombre} y deseo tener una clase presencial. ¿Podríamos coordinar?`,
  },
  {
    clave: 'planes',
    titulo: 'Consulta de planes',
    mensaje: (nombre) => `Hola, soy ${nombre} y tengo una consulta acerca de los planes disponibles.`,
  },
  {
    clave: 'rutinas',
    titulo: 'Consulta de rutinas',
    mensaje: (nombre) => `Hola, soy ${nombre} y tengo una consulta acerca de las rutinas predeterminadas.`,
  },
];

// Abre el chat del entrenador con el mensaje del motivo elegido en la ventana.
export async function contactarEntrenador(clave) {
  const motivo = MOTIVOS_CONTACTO.find((opcion) => opcion.clave === clave);
  if (!motivo) return;
  const nombre = await obtenerNombreCliente();
  await abrirEnlaceWhatsApp(NUMERO_WHATSAPP_ENTRENADOR, motivo.mensaje(nombre));
}

// Abre WhatsApp para que el profesional pueda responder desde sus chats.
export async function abrirAppWhatsApp() {
  try {
    await Linking.openURL('whatsapp://');
  } catch {
    const tienda = Platform.OS === 'ios'
      ? 'https://apps.apple.com/app/whatsapp-messenger/id310633997'
      : 'https://play.google.com/store/apps/details?id=com.whatsapp';
    Alert.alert('WhatsApp no está instalado', 'Instálalo para poder conversar con tus clientes.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Descargar', onPress: () => Linking.openURL(tienda) },
    ]);
  }
}

// El profesional abre WhatsApp para escribirle a un alumno y se registra el aviso en P-Trainer.
export async function escribirleAlCliente(alumnoId) {
  if (/^[0-9a-f]{24}$/i.test(String(alumnoId ?? ''))) {
    api('/avisos/mensaje-profesor/', { method: 'POST', body: { alumno_id: alumnoId } }).catch(() => {});
  }
  return abrirAppWhatsApp();
}
