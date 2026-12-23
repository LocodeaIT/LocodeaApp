/**
 * Repositorio de DEMOSTRACIÓN de Marketing: en memoria y guardado en
 * localStorage. Solo se carga con `VITE_DEMO=1`. Empresas inventadas, una en
 * cada fase, para ver la pantalla entera sin tocar Dataverse.
 */
import type { MarketingRepositorio } from './repo'
import type { Campana, CorreoCampana, EmpresaCampana } from './types'
import { REGLAS_DEFECTO, empresaVacia } from './types'
import { hoy, sumarDias } from '../domain/fechas'

const CLAVE = 'locodea.marketing.demo.v2'

interface Datos { campanas: Campana[]; empresas: EmpresaCampana[]; correos: CorreoCampana[] }

const CAMPANA = 'demo-camp-1'

function empresa(n: number, parcial: Partial<EmpresaCampana>): EmpresaCampana {
  return { ...empresaVacia(), id: `demo-emp-${n}`, campanaId: CAMPANA, creadoEl: `${sumarDias(hoy(), -20)}T09:00:00.000Z`, ...parcial }
}

function secuencia(empresaId: string, nombre: string, para: string, tema: string): CorreoCampana[] {
  const base = { empresaId, campanaId: CAMPANA, para, nombrePara: nombre, estado: 'esperando' as const, programadoPara: null, enviadoEl: null, conversacionId: '', error: '' }
  const n = nombre.split(' ')[0]
  return [
    { ...base, id: `${empresaId}-1`, paso: 1, diasTras: 0, asunto: tema,
      cuerpo: `Hola ${n},\n\nComo te dije, te dejo lo que hemos preparado para vosotros: una maqueta de ${tema} con vuestros pasos de ahora y cómo quedarían.\n\nSon dos minutos de vídeo y una página. ¿Te lo enseño en 20 minutos el martes o el jueves?\n\nUn saludo,\nJesús Alonso\nlocodea.` },
    { ...base, id: `${empresaId}-2`, paso: 2, diasTras: 3, asunto: `RE: ${tema}`,
      cuerpo: `${n}, una cosa que se me quedó fuera: la maqueta funciona en el móvil, sin instalar nada. ¿Le echas un ojo?\n\nJesús` },
    { ...base, id: `${empresaId}-3`, paso: 3, diasTras: 5, asunto: `RE: ${tema}`,
      cuerpo: `${n}, no te escribo más sobre esto. Si en algún momento os encaja, la maqueta sigue ahí. ¿Lo dejamos para más adelante?\n\nJesús` },
  ]
}

function semilla(): Datos {
  const campanas: Campana[] = [{
    id: CAMPANA, nombre: 'Piloto Henares', descripcion: 'Cinco empresas del Corredor con un desarrollo gratuito cada una.', enMarcha: false,
    modo: 'borradores', remitente: 'info@locodea.com', reglas: { ...REGLAS_DEFECTO }, activa: true,
  }]
  const empresas: EmpresaCampana[] = [
    empresa(1, { empresa: 'Talleres Ribera', web: 'talleresribera.example', sector: 'Mantenimiento industrial', municipio: 'Alcalá de Henares', empleados: 35,
      contacto: 'Lucía Martín', cargo: 'Gerente', correo: 'lucia@talleresribera.example', fase: 'propuesta', puntuacion: 82,
      senales: '· Oferta de empleo de administrativo para «pasar partes a Excel».\n· 4 reseñas de clientes que se quejan de esperar el parte firmado.',
      investigacion: 'Mantenimiento de climatización e instalaciones en naves del Corredor. 3 furgonetas, cada parte va por su lado.',
      tipoPropuesta: 'parte-mantenimiento', tituloPropuesta: 'Parte de trabajo con firma para Talleres Ribera', propuestaUrl: 'https://example.com/ribera', tienePdf: false, maquetaUrl: 'https://example.com/ribera/maqueta',
      mensajePermiso: 'Hola Lucía, he visto que buscáis a alguien para pasar los partes a Excel. Os he preparado una maqueta de parte en el móvil con firma del cliente. ¿Te la mando por correo?',
      guion: '1. Presentación en una frase.\n2. «He visto la oferta de administrativo…»\n3. Pedir permiso para mandar la maqueta.' }),
    empresa(2, { empresa: 'Distribuciones Nara', sector: 'Distribución alimentaria', municipio: 'Torrejón de Ardoz', empleados: 60, contacto: 'Andrés Gil', cargo: 'Director de operaciones',
      correo: 'andres@nara.example', fase: 'permiso', puntuacion: 74, tipoPropuesta: 'pedidos-ia', tituloPropuesta: 'Pedidos por correo leídos solos',
      permisoCanal: 'linkedin', permisoFecha: sumarDias(hoy(), -1), permisoNota: '«Sí, mándamelo y lo vemos con el jefe de almacén.»' }),
    empresa(3, { empresa: 'Gráficas Sol', sector: 'Artes gráficas', municipio: 'Daganzo', empleados: 22, contacto: 'Marta Ruiz', cargo: 'Socia', correo: 'marta@graficassol.example',
      fase: 'secuencia', puntuacion: 66, tipoPropuesta: 'panel-gerencia', tituloPropuesta: 'Panel de una página para gerencia', permisoCanal: 'visita', permisoFecha: sumarDias(hoy(), -9) }),
    empresa(4, { empresa: 'Montajes Henar', sector: 'Instalaciones eléctricas', municipio: 'Meco', empleados: 40, contacto: 'Pablo Soto', cargo: 'Jefe de obra', correo: 'pablo@henar.example',
      fase: 'reunion', puntuacion: 71, tipoPropuesta: 'control-obra', tituloPropuesta: 'Control de obra en tablet', permisoCanal: 'llamada', permisoFecha: sumarDias(hoy(), -15),
      fechaRespuesta: `${sumarDias(hoy(), -12)}T10:14:00.000Z`, respuesta: 'Me interesa, ¿podéis el jueves a las 10?' }),
    empresa(5, { empresa: 'Plásticos Camarma', sector: 'Fabricación', municipio: 'Camarma de Esteruelas', empleados: 85, contacto: '', fase: 'cargada' }),
    empresa(6, { empresa: 'Transportes Vega', sector: 'Transporte', municipio: 'Alcalá de Henares', empleados: 30, contacto: 'Irene Vega', cargo: 'Gerente', correo: 'irene@tvega.example',
      fase: 'investigada', puntuacion: 58, senales: '· Albaranes firmados a mano en las fotos de su web.', tipoPropuesta: 'entregas' }),
  ]
  const correos = [
    ...secuencia('demo-emp-1', 'Lucía Martín', 'lucia@talleresribera.example', 'partes de mantenimiento en Talleres Ribera'),
    ...secuencia('demo-emp-2', 'Andrés Gil', 'andres@nara.example', 'pedidos por correo en Nara'),
    ...secuencia('demo-emp-3', 'Marta Ruiz', 'marta@graficassol.example', 'panel de gerencia para Gráficas Sol'),
    ...secuencia('demo-emp-4', 'Pablo Soto', 'pablo@henar.example', 'control de obra en Montajes Henar'),
  ]
  const marcar = (id: string, cambios: Partial<CorreoCampana>) => Object.assign(correos.find(c => c.id === id)!, cambios)
  marcar('demo-emp-3-1', { estado: 'enviado', enviadoEl: `${sumarDias(hoy(), -8)}T08:42:00.000Z` })
  marcar('demo-emp-3-2', { estado: 'enviado', enviadoEl: `${sumarDias(hoy(), -4)}T09:03:00.000Z` })
  marcar('demo-emp-3-3', { estado: 'programado', programadoPara: `${sumarDias(hoy(), 2)}T08:51:00.000Z` })
  marcar('demo-emp-4-1', { estado: 'enviado', enviadoEl: `${sumarDias(hoy(), -14)}T08:35:00.000Z` })
  marcar('demo-emp-4-2', { estado: 'cancelado' })
  marcar('demo-emp-4-3', { estado: 'cancelado' })

  // Marketing › LinkedIn: una lista aparte, sin correos (la manda Jesús a mano).
  const LI = 'demo-li-1'
  campanas.push({ id: LI, nombre: 'LinkedIn · contactos de ejemplo', descripcion: 'Contactos inventados para ver el apartado de LinkedIn.', enMarcha: false,
    modo: 'borradores', remitente: 'info@locodea.com', reglas: { ...REGLAS_DEFECTO, canal: 'linkedin' }, activa: true })
  const li = (n: number, p: Partial<EmpresaCampana>): EmpresaCampana => ({ ...empresa(100 + n, p), campanaId: LI, linkedin: 'https://www.linkedin.com/in/ejemplo' })
  empresas.push(
    li(1, { contacto: 'Laura Prieto', cargo: 'Directora de calidad', empresa: 'Válvulas Ejemplo', municipio: 'Guadalajara', tipoPropuesta: 'li-cliente', puntuacion: 90, fase: 'propuesta', senales: 'Martes',
      tituloPropuesta: 'Auditoría gratuita de una hora.', investigacion: 'Fabricante con inspecciones de calidad en cada lote.',
      mensajePermiso: 'Hola Laura, gracias por conectar. He visto que en Válvulas Ejemplo cada lote pasa por inspección de calidad antes de salir. En locodea. digitalizamos los sistemas de empresas industriales con Microsoft 365: programas vuestros, hechos a vuestra manera y que podéis cambiar cuando queráis. ¿Te parece si hacemos una auditoría gratuita de una hora, sin compromiso, para ver qué procesos encajarían?',
      guion: 'Hola Laura, te escribo de nuevo por si se quedó perdido el mensaje. La auditoría es una hora por Teams. ¿Te viene bien alguna mañana de la semana que viene?' }),
    li(2, { contacto: 'Raúl Sanz', cargo: 'Socio', empresa: 'Asesores Ejemplo', municipio: 'Madrid', tipoPropuesta: 'li-canal', puntuacion: 70, fase: 'secuencia', permisoFecha: sumarDias(hoy(), -8),
      tituloPropuesta: 'Ser el equipo técnico de sus clientes.', mensajePermiso: 'Hola Raúl, gracias por conectar. ¿Hablamos?',
      guion: 'Hola Raúl, retomo el mensaje por si se quedó perdido. ¿Lo hablamos en enero?' }),
    li(3, { contacto: 'Sara Gómez', cargo: 'Desarrolladora de Power Apps', empresa: 'Freelance', municipio: 'Sevilla', tipoPropuesta: 'li-tecnico', puntuacion: 50, fase: 'respondio',
      permisoFecha: sumarDias(hoy(), -3), respuesta: 'Me encantaría, hablamos el jueves.', mensajePermiso: 'Hola Sara, gracias por conectar. ¿Te parece?' }),
  )
  return { campanas, empresas, correos }
}

function leer(): Datos {
  try {
    const t = localStorage.getItem(CLAVE)
    if (t) return JSON.parse(t) as Datos
  } catch { /* datos corruptos: se vuelve a la semilla */ }
  const d = semilla()
  escribir(d)
  return d
}
function escribir(d: Datos) {
  try { localStorage.setItem(CLAVE, JSON.stringify(d)) } catch { /* modo privado */ }
}
const esperar = () => new Promise(r => setTimeout(r, 120))

function poner<T extends { id: string }>(lista: T[], fila: T): T[] {
  return lista.some(x => x.id === fila.id) ? lista.map(x => (x.id === fila.id ? fila : x)) : [...lista, fila]
}

export const marketingRepoDemo: MarketingRepositorio = {
  async cargar() { await esperar(); return leer() },
  async guardarCampana(c) { const d = leer(); d.campanas = poner(d.campanas, c); escribir(d) },
  async guardarEmpresa(e) { const d = leer(); d.empresas = poner(d.empresas, e); escribir(d) },
  async actualizarEmpresa(id, cambios) { const d = leer(); d.empresas = d.empresas.map(e => (e.id === id ? { ...e, ...cambios } : e)); escribir(d) },
  async guardarCorreo(c) { const d = leer(); d.correos = poner(d.correos, c); escribir(d) },
  async actualizarCorreo(id, cambios) { const d = leer(); d.correos = d.correos.map(c => (c.id === id ? { ...c, ...cambios } : c)); escribir(d) },
  async borrarEmpresa(id) { const d = leer(); d.empresas = d.empresas.filter(e => e.id !== id); d.correos = d.correos.filter(c => c.empresaId !== id); escribir(d) },
}
