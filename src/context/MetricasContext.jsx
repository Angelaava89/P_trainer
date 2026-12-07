import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from './AuthContext';

// El peso actual y su historial usan los campos existentes del perfil del alumno:
//   datos.pesoActual -> valor actual (lo actualiza el entrenador con POST /api/metricas/peso/<alumno_id>/)
//   metricas.pesos[] -> registros { fecha, peso } que ingresa el entrenador; aquí solo se leen (GET)
//   metricas.medidas[] -> medidas corporales que también pueden incluir el peso de ese día
const MetricasContext = createContext(null);
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

// Convierte una fecha ISO en fecha local para que no cambie el día por la zona horaria.
function aFecha(valor) {
  if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}/.test(valor)) {
    const [anio, mes, dia] = valor.slice(0, 10).split('-').map(Number);
    return new Date(anio, mes - 1, dia, 12);
  }
  return new Date(valor);
}

// Conserva la fecha original y añade una etiqueta corta para las listas y los gráficos.
function conEtiqueta(registro) {
  const fechaOriginal = registro.fechaISO || registro.fecha;
  const fecha = aFecha(fechaOriginal);
  const etiqueta = Number.isNaN(fecha.getTime())
    ? String(fechaOriginal ?? '')
    : `${String(fecha.getDate()).padStart(2, '0')} ${MESES_CORTOS[fecha.getMonth()]}`;
  return { ...registro, fechaISO: fechaOriginal, fecha: etiqueta };
}

export function MetricasProvider({ children }) {
  const { usuario } = useAuth();
  const usuarioId = usuario?.id ?? null;

  const [medidasHistorial, setMedidasHistorial] = useState([]);
  const [pesosRegistrados, setPesosRegistrados] = useState([]);
  const [pesoActual, setPesoActual] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const usuarioAnterior = useRef(usuarioId);

  // Lee desde Mongo las medidas corporales, el historial de peso y el peso actual.
  const recargar = useCallback(async () => {
    if (!usuarioId) return;
    const [medidas, datos, pesos] = await Promise.all([
      api('/medidas/').catch(() => null),
      api('/datos/').catch(() => null),
      api(`/metricas/peso/${encodeURIComponent(usuarioId)}/`).catch(() => null),
    ]);
    if (Array.isArray(medidas)) setMedidasHistorial(medidas.map(conEtiqueta));
    if (Array.isArray(pesos)) setPesosRegistrados(pesos.map(conEtiqueta));

    const pesoDelPerfil = Number(datos?.pesoActual);
    const pesoMasReciente = Array.isArray(pesos) && pesos.length
      ? Number(pesos[pesos.length - 1]?.peso)
      : 0;
    const ultimaMedida = Array.isArray(medidas) && medidas.length
      ? Number(medidas[medidas.length - 1]?.peso)
      : 0;
    if (pesoDelPerfil > 0) setPesoActual(pesoDelPerfil);
    else if (pesoMasReciente > 0) setPesoActual(pesoMasReciente);
    else if (ultimaMedida > 0) setPesoActual(ultimaMedida);
  }, [usuarioId]);

  useEffect(() => {
    const anterior = usuarioAnterior.current;
    usuarioAnterior.current = usuarioId;

    if (anterior !== null && anterior !== usuarioId) {
      setMedidasHistorial([]);
      setPesosRegistrados([]);
      setPesoActual(null);
      setPerfil(null);
    }
    setError('');
    if (!usuarioId) return;

    // Mientras llega la respuesta, se usa el peso que vino con el login.
    if (Number(usuario?.datos?.pesoActual) > 0) setPesoActual(Number(usuario.datos.pesoActual));
    setCargando(true);
    recargar()
      .catch((e) => setError(e?.message || 'No se pudieron cargar las métricas.'))
      .finally(() => setCargando(false));
  }, [usuarioId]);

  // Combina el historial de pesos con el peso guardado junto a las medidas, sin repetir el mismo dato del mismo día.
  const pesoHistorial = useMemo(() => {
    const puntosPesos = pesosRegistrados
      .map((registro, indice) => ({
        _id: `peso-${indice}`,
        origen: 'peso',
        kg: Number(registro.peso),
        fecha: registro.fecha,
        fechaISO: registro.fechaISO,
      }))
      .filter((punto) => punto.kg > 0);
    const clavesPesos = new Set(puntosPesos.map((punto) => `${String(punto.fechaISO || punto.fecha).slice(0, 10)}|${punto.kg}`));
    const puntosMedidas = medidasHistorial
      .map((medida, indice) => ({
        _id: `medida-${indice}`,
        origen: 'medida',
        kg: Number(medida.peso),
        fecha: medida.fecha,
        fechaISO: medida.fechaISO,
      }))
      .filter((punto) => punto.kg > 0 && !clavesPesos.has(`${String(punto.fechaISO || punto.fecha).slice(0, 10)}|${punto.kg}`));
    const ordenarPorFecha = (a, b) => {
      const fechaA = new Date(a.fechaISO || '').getTime();
      const fechaB = new Date(b.fechaISO || '').getTime();
      return (Number.isNaN(fechaA) ? 0 : fechaA) - (Number.isNaN(fechaB) ? 0 : fechaB);
    };
    const puntos = [...puntosMedidas, ...puntosPesos].sort(ordenarPorFecha);

    const ultimo = puntos[puntos.length - 1];
    if (pesoActual && (!ultimo || ultimo.kg !== pesoActual)) {
      puntos.push({ _id: 'actual', origen: 'actual', kg: pesoActual, fecha: 'Actual', fechaISO: new Date().toISOString() });
    }
    return puntos;
  }, [medidasHistorial, pesosRegistrados, pesoActual]);

  // Guarda el peso de hoy en datos.pesoActual. Lanza el error si Django lo rechaza
  // (por ejemplo, 400 si la persona todavía no completa "Tus métricas").
  const agregarPeso = async (kg) => {
    await api('/datos/', { method: 'PATCH', body: { pesoActual: kg } });
    setPesoActual(kg);
    return true;
  };

  // Solo el peso actual se puede editar: los pesos de medidas antiguas quedan como registro histórico.
  const actualizarPeso = async (id, kg) => {
    if (id !== 'actual' && id !== pesoHistorial[pesoHistorial.length - 1]?._id) return false;
    await agregarPeso(kg);
    return true;
  };

  // Guarda una medición completa en medidas[] con el peso de ese día.
  // medidas = { pecho, cintura, brazo, pierna, peso? } — si no viene peso se usa el actual.
  const agregarMedidas = async (medidas) => {
    const peso = Number(medidas.peso) > 0 ? Number(medidas.peso) : pesoActual;
    if (!usuarioId || !peso) return false;
    try {
      const respuesta = await api('/medidas/', { method: 'POST', body: { ...medidas, peso } });
      const nueva = respuesta?.medidas ?? respuesta;
      setMedidasHistorial((historial) => [...historial, conEtiqueta(nueva)]);
      return true;
    } catch {
      return false;
    }
  };

  // Mantiene las métricas recientes en memoria para que el perfil las pueda mostrar tras editarlas.
  const guardarPerfil = async (datos) => {
    setPerfil((anterior) => ({ ...anterior, ...datos }));
  };

  return (
    <MetricasContext.Provider
      value={{
        pesoHistorial,
        medidasHistorial,
        pesoActual,
        perfil,
        agregarPeso,
        actualizarPeso,
        agregarMedidas,
        guardarPerfil,
        recargar,
        cargando,
        error,
      }}
    >
      {children}
    </MetricasContext.Provider>
  );
}

export function useMetricas() {
  const context = useContext(MetricasContext);
  if (!context) throw new Error('useMetricas debe usarse dentro de MetricasProvider');
  return context;
}
