/**
 * Marketing: campañas de captación.
 *
 * Una campaña reúne empresas cargadas a mano (la búsqueda de clientes se hace
 * aparte). Para cada empresa, la skill `propuestas-locodea` deja hecha la
 * investigación, un desarrollo gratuito a su medida (publicado) y cuatro
 * correos: la pregunta (paso 0) y la secuencia de la propuesta (pasos 1 a 3).
 *
 * Con la campaña en marcha («play»), la pregunta sale sola, por tandas, a las
 * empresas con la propuesta publicada (decisión de Jesús del 20/12/2026,
 * sabiendo el riesgo de la LSSI art. 21: ver los frenos en REGLAS_DEFECTO).
 * Si contestan con interés, Power Automate apunta el permiso y manda la
 * propuesta y dos seguimientos; si dicen que no o «baja», se para. A quien dio
 * permiso por otro canal (LinkedIn, llamada, visita) no se le pregunta: recibe
 * directamente la secuencia.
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
  /** Máximo de preguntas (correo 0) que manda la campaña en total. */
  topePreguntas: number
  /** Si Power Automate la paró solo (rebotes, bajas o errores): por qué y cuándo. */
  pausa?: string
  /** Última vez que se puso en marcha (ISO): los frenos de Power Automate solo cuentan lo de después. */
  reanudadaEl?: string
  /**
   * Canal de la campaña. «linkedin»: mensajes que Jesús manda a mano desde
   * LinkedIn (apartado Marketing › LinkedIn). No tiene correos, no se pone en
   * marcha y Power Automate no la toca. Sin valor = correo.
   */
  canal?: 'correo' | 'linkedin'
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

/** Descarga el PDF guardado en la empresa (columna de archivo de Dataverse), con la sesión de Microsoft 365 del navegador. */
export const enlacePdf = (empresaId: string): string => `https://locodea.crm4.dynamics.com/api/data/v9.2/loc_campanaempresas(${empresaId})/loc_propuestapdf/$value`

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
  /** Hay una propuesta en PDF guardada en Dataverse (loc_propuestapdf). Solo lectura: la sube cargar.mjs y la adjunta Power Automate. */
  tienePdf: boolean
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
  /** 0 = la pregunta (sale sin permiso); 1 = la propuesta; 2 y 3 = seguimientos. */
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
  propuesta: 'Todo preparado. Con la campaña en marcha le sale sola la pregunta; si quieres, pide tú el permiso por LinkedIn, llamada o visita.',
  permiso: 'Ha dicho que sí (a la pregunta o por otro canal): le sale la propuesta y sus seguimientos.',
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
  esperando: 'En espera', programado: 'Programado', borrador: 'Borrador creado', enviado: 'Enviado', cancelado: 'Cancelado', error: 'Error',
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
  { codigo: 'programas-medida', nombre: 'Programas a medida (propuesta en PDF)', para: 'Industria y pymes' },
  { codigo: 'semaforo', nombre: 'Auditoría semáforo en vídeo', para: 'Sin señal clara' },
]

export const nombreTipo = (codigo: string): string => CATALOGO.find(c => c.codigo === codigo)?.nombre ?? (codigo || 'Sin elegir')

/** Nombre de cada paso de la secuencia. */
export const nombrePaso = (paso: number): string => (paso === 0 ? 'La pregunta' : paso === 1 ? 'Correo 1 · la propuesta' : `Correo ${paso} · seguimiento`)

/**
 * Frenos para que Microsoft no frene la cuenta (21/12/2026, Jesús pidió más
 * ritmo): tandas que crecen por semanas (10 al día la primera, luego 20, 30 y
 * 40 como mucho), de lunes a viernes de 7:00 a 20:00, de 6 a 12 minutos entre
 * correos y uno cada 5 minutos como mucho (Power Automate), un primer correo
 * al día por dominio y un tope de 200 preguntas por campaña. Power Automate pausa la
 * campaña solo si en 7 días hay 3 rebotes o bajas, o 3 errores en un día.
 */
export const REGLAS_DEFECTO: ReglasEnvio = {
  porDia: 40,
  rampa: [10, 20, 30, 40],
  esperaMin: 6,
  esperaMax: 12,
  dias: [1, 2, 3, 4, 5],
  ventanas: ['07:00-20:00'],
  festivos: [
    '2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01', '2027-01-06', '2027-03-25', '2027-03-26', '2027-05-03',
    '2027-05-15', '2027-10-12', '2027-11-01', '2027-12-06', '2027-12-08', '2027-12-24', '2027-12-31',
  ],
  inicio: null,
  firma: 'Jesús Alonso\nlocodea. · consultora de Power Platform para pymes',
  topePreguntas: 200,
}

/** Pie de la pregunta (correo 0): quién escribe y cómo no recibir más. */
export const PIE_PREGUNTA = 'locodea. · Madrid · locodea.com. Es el único correo que os mando si no contestáis. Si no queréis saber nada, contestad «baja» y no os volveremos a escribir. Privacidad: https://locodea.com/privacidad.html'

export const PIE_LEGAL = 'Comunicación comercial de locodea. Te escribo porque {permiso}. Usamos tu correo solo para esta conversación. Si prefieres que no te vuelva a escribir, contesta «baja» y no recibirás más correos. Privacidad: https://locodea.com/privacidad.html'

/** Campañas de LinkedIn: aparte del envío automático de correo. */
export const esLinkedin = (c: Pick<Campana, 'reglas'> | null | undefined): boolean => c?.reglas?.canal === 'linkedin'

export function campanaVacia(): Omit<Campana, 'id'> {
  return { nombre: '', descripcion: '', enMarcha: false, modo: 'borradores', remitente: 'info@locodea.com', reglas: { ...REGLAS_DEFECTO }, activa: true }
}

export function empresaVacia(): Omit<EmpresaCampana, 'id' | 'creadoEl'> {
  return {
    campanaId: null, empresa: '', web: '', sector: '', municipio: '', empleados: null, contacto: '', cargo: '', correo: '', telefono: '', linkedin: '',
    fase: 'cargada', puntuacion: null, senales: '', investigacion: '', tipoPropuesta: '', tituloPropuesta: '', propuestaUrl: '', tienePdf: false, maquetaUrl: '',
    mensajePermiso: '', guion: '', permisoCanal: null, permisoFecha: null, permisoNota: '', fechaRespuesta: null, respuesta: '', notas: '',
  }
}
