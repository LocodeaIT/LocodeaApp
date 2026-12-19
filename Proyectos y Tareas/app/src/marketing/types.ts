/**
 * Marketing: campañas de captación con permiso previo.
 *
 * Una campaña reúne empresas cargadas a mano (la búsqueda de clientes se hace
 * aparte). Para cada empresa, la skill `propuestas-locodea` deja hecha la
 * investigación, un desarrollo gratuito a su medida y la secuencia de tres
 * correos. Ningún correo sale sin permiso registrado (canal, fecha y lo que
 * dijo): lo exige la LSSI (art. 21) también entre empresas. Con el permiso y la
 * campaña en marcha («play»), la app programa la secuencia y Power Automate la
 * envía, lee las respuestas y para la secuencia de quien contesta.
 *
 * Tablas: loc_campana, loc_campanaempresa y loc_campanacorreo
 * (scripts/marketing-esquema.mjs).
 */

export type Fase =
  | 'cargada' | 'investigada' | 'propuesta' | 'permiso' | 'secuencia'
  | 'respondio' | 'reunion' | 'cliente' | 'noInteresa' | 'noContactar'

export type CanalPermiso = 'linkedin' | 'llamada' | 'visita' | 'nosEscribio' | 'evento' | 'cliente'

export type EstadoCorreo = 'esperando' | 'programado' | 'borrador' | 'enviado' | 'cancelado' | 'error'

export type ModoSalida = 'borradores' | 'real'

/** Reglas de envío de una campaña (JSON en loc_config). */
export interface ReglasEnvio {
  /** Tope de primeros correos al día cuando la rampa ha terminado. */
  porDia: number
  /** Rampa semanal desde `inicio`: 5 → 10 → 20 → 25. */
  rampa: number[]
  /** Minutos entre dos correos (mínimo y máximo; el reparto es estable, no al azar). */
  esperaMin: number
  esperaMax: number
  /** Días de la semana con envío (1 = lunes … 7 = domingo). */
  dias: number[]
  /** Ventanas de envío en hora de Madrid, «HH:MM-HH:MM». */
  ventanas: string[]
  /** Días sin envío (YYYY-MM-DD). */
  festivos: string[]
  /** Primer día de la rampa (YYYY-MM-DD); null = el día que se pulsa play. */
  inicio: string | null
  /** Firma que se añade al final de cada correo, antes del pie legal. */
  firma: string
}

export interface Campana {
  id: string
  nombre: string
  descripcion: string
  enMarcha: boolean
  modo: ModoSalida
  remitente: string
  reglas: ReglasEnvio
  activa: boolean
}

export interface EmpresaCampana {
  id: string
  campanaId: string | null
  empresa: string
  web: string
  sector: string
  municipio: string
  empleados: number | null
  contacto: string
  cargo: string
  correo: string
  telefono: string
  linkedin: string
  fase: Fase
  puntuacion: number | null
  senales: string
  investigacion: string
  /** Código del catálogo (partes-tablet, pedidos-ia…). */
  tipoPropuesta: string
  tituloPropuesta: string
  propuestaUrl: string
  maquetaUrl: string
  mensajePermiso: string
  guion: string
  permisoCanal: CanalPermiso | null
  permisoFecha: string | null
  permisoNota: string
  fechaRespuesta: string | null
  respuesta: string
  notas: string
  creadoEl: string
}

export interface CorreoCampana {
  id: string
  empresaId: string
  campanaId: string | null
  paso: number
  /** Días hábiles tras el correo anterior (0 en el primero). */
  diasTras: number
  asunto: string
  cuerpo: string
  para: string
  nombrePara: string
  estado: EstadoCorreo
  /** ISO en UTC. */
  programadoPara: string | null
  enviadoEl: string | null
  conversacionId: string
  error: string
}

export const FASES: Fase[] = ['cargada', 'investigada', 'propuesta', 'permiso', 'secuencia', 'respondio', 'reunion', 'cliente', 'noInteresa', 'noContactar']

export const ETIQUETA_FASE: Record<Fase, string> = {
  cargada: 'Cargada', investigada: 'Investigada', propuesta: 'Propuesta lista', permiso: 'Con permiso',
  secuencia: 'En secuencia', respondio: 'Respondió', reunion: 'Reunión', cliente: 'Cliente',
  noInteresa: 'No interesa', noContactar: 'No contactar',
}

export const AYUDA_FASE: Record<Fase, string> = {
  cargada: 'Recién cargada: falta investigarla.',
  investigada: 'Investigada: falta elegir y preparar el desarrollo gratuito.',
  propuesta: 'Todo preparado. Toca pedir permiso por LinkedIn, llamada o visita.',
  permiso: 'Ha dicho que sí: sus correos entran en la cola en cuanto la campaña está en marcha.',
  secuencia: 'Recibiendo la secuencia de correos.',
  respondio: 'Ha contestado: la secuencia se ha parado. Sigue tú a mano.',
  reunion: 'Hay reunión.',
  cliente: 'Es cliente.',
  noInteresa: 'Ha dicho que no le interesa.',
  noContactar: 'No volver a escribir (baja, rebote o queja).',
}

/** Fases en las que ya no se le escribe nada automático. */
export const FASES_CERRADAS: Fase[] = ['respondio', 'reunion', 'cliente', 'noInteresa', 'noContactar']

export const ETIQUETA_CANAL: Record<CanalPermiso, string> = {
  linkedin: 'LinkedIn', llamada: 'Llamada', visita: 'Visita', nosEscribio: 'Nos escribió', evento: 'Evento', cliente: 'Ya es cliente',
}

/** Cómo se cuenta en el pie legal cada canal: «me dijiste … por X que te lo enviara». */
export const CANAL_EN_FRASE: Record<CanalPermiso, string> = {
  linkedin: 'por LinkedIn', llamada: 'por teléfono', visita: 'en persona', nosEscribio: 'por correo', evento: 'en el evento', cliente: 'como cliente',
}

export const ETIQUETA_ESTADO_CORREO: Record<EstadoCorreo, string> = {
  esperando: 'Esperando permiso', programado: 'Programado', borrador: 'Borrador creado', enviado: 'Enviado', cancelado: 'Cancelado', error: 'Error',
}

/** Catálogo de desarrollos gratuitos (ver la skill propuestas-locodea). */
export const CATALOGO: { codigo: string; nombre: string; para: string }[] = [
  { codigo: 'partes-tablet', nombre: 'App de partes e inspección en tablet', para: 'Fabricación' },
  { codigo: 'pedidos-ia', nombre: 'Lector de pedidos y albaranes con IA', para: 'Distribución y almacén' },
  { codigo: 'parte-mantenimiento', nombre: 'Parte de trabajo con firma y aviso al cliente', para: 'Servicio técnico y mantenimiento' },
  { codigo: 'control-obra', nombre: 'Control de obra', para: 'Construcción e instalaciones' },
  { codigo: 'entregas', nombre: 'Entregas con albarán digital', para: 'Transporte y reparto' },
  { codigo: 'panel-gerencia', nombre: 'Panel de una página para gerencia', para: 'Cualquier pyme' },
  { codigo: 'asistente-web', nombre: 'Asistente de preguntas y portal de cliente', para: 'Servicios profesionales' },
  { codigo: 'semaforo', nombre: 'Auditoría semáforo en vídeo', para: 'Sin señal clara' },
]

export const nombreTipo = (codigo: string): string => CATALOGO.find(c => c.codigo === codigo)?.nombre ?? (codigo || 'Sin elegir')

export const REGLAS_DEFECTO: ReglasEnvio = {
  porDia: 25,
  rampa: [5, 10, 20, 25],
  esperaMin: 8,
  esperaMax: 15,
  dias: [1, 2, 3, 4],
  ventanas: ['08:30-12:30', '16:00-18:00'],
  festivos: [
    '2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01', '2027-01-06', '2027-03-25', '2027-03-26', '2027-05-03',
    '2027-05-15', '2027-10-12', '2027-11-01', '2027-12-06', '2027-12-08', '2027-12-24', '2027-12-31',
  ],
  inicio: null,
  firma: 'Jesús Alonso\nlocodea. · consultora de Power Platform para pymes',
}

export const PIE_LEGAL = 'Comunicación comercial de locodea. Te escribo porque {permiso}. Usamos tu correo solo para esta conversación. Si prefieres que no te vuelva a escribir, contesta «baja» y no recibirás más correos. Privacidad: https://locodea.com/privacidad.html'

export function campanaVacia(): Omit<Campana, 'id'> {
  return { nombre: '', descripcion: '', enMarcha: false, modo: 'borradores', remitente: 'admin@locodea.com', reglas: { ...REGLAS_DEFECTO }, activa: true }
}

export function empresaVacia(): Omit<EmpresaCampana, 'id' | 'creadoEl'> {
  return {
    campanaId: null, empresa: '', web: '', sector: '', municipio: '', empleados: null, contacto: '', cargo: '', correo: '', telefono: '', linkedin: '',
    fase: 'cargada', puntuacion: null, senales: '', investigacion: '', tipoPropuesta: '', tituloPropuesta: '', propuestaUrl: '', maquetaUrl: '',
    mensajePermiso: '', guion: '', permisoCanal: null, permisoFecha: null, permisoNota: '', fechaRespuesta: null, respuesta: '', notas: '',
  }
}
