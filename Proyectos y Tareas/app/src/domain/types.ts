/**
 * Modelo de dominio de Locodea: objetivos semanales, tareas y To Do.
 *
 * Todo lo que ve la UI pasa por estos tipos. La capa de datos (local o
 * Dataverse) se encarga de traducir a/desde su almacenamiento.
 */

/** asesor: gestor o asesor externo, con acceso de solo lectura a la Gestoría. */
export type Rol = 'socio' | 'colaborador' | 'asesor'

export const NOMBRE_ROL: Record<Rol, string> = { socio: 'Socio', colaborador: 'Colaborador', asesor: 'Asesor (solo lectura)' }

export interface Miembro {
  id: string
  nombre: string
  iniciales: string
  email: string
  /** Color de avatar/etiquetas, en hex. */
  color: string
  rol: Rol
  activo: boolean
}

export type EstadoProyecto = 'activo' | 'pausado' | 'cerrado'

/** Icono de un apartado: la familia de tecnología o de trabajo que agrupa. */
export type IconoApartado = 'app' | 'grafico' | 'flujo' | 'erp' | 'ventas' | 'web' | 'ia' | 'contenido' | 'general'

/**
 * Un apartado de un proyecto: el bloque de trabajo que agrupa sus tareas (una
 * tecnología, una fase, un entregable). Viaja con su proyecto, como el
 * checklist con su tarea; el orden es el de la lista.
 */
export interface ApartadoProyecto {
  id: string
  nombre: string
  descripcion: string
  icono: IconoApartado
}

export interface Proyecto {
  id: string
  nombre: string
  cliente: string
  /** Proyecto propio de Locodea, sin cliente: la ficha se simplifica. */
  interno: boolean
  /** Carpeta de documentación (SharePoint de Locodea). */
  enlaceDocumentos: string
  apartados: ApartadoProyecto[]
  color: string
  estado: EstadoProyecto
  responsableId: string | null
  descripcion: string
  fechaInicio: string | null
  fechaFin: string | null
  /** Horas vendidas/presupuestadas. Enlace futuro con el CRM financiero. */
  horasPresupuestadas: number | null
  creadoEl: string
}

/**
 * La semana es solo el contenedor temporal de los objetivos: el lunes que la
 * identifica. No tiene ciclo de aprobación; cada quien añade objetivos y los
 * marca cuando los cumple.
 */
export interface Semana {
  id: string
  /** Lunes de la semana, en formato YYYY-MM-DD. Identifica la semana. */
  inicio: string
}

export type Prioridad = 'alta' | 'media' | 'baja'

export type EstadoObjetivo = 'pendiente' | 'cumplido'

export interface Objetivo {
  id: string
  semanaId: string
  proyectoId: string | null
  /** null = objetivo general del equipo, sin duenno concreto. */
  responsableId: string | null
  titulo: string
  descripcion: string
  prioridad: Prioridad
  estado: EstadoObjetivo
  orden: number
  /** Cuándo se marcó como cumplido. */
  cumplidoEl: string | null
  creadoEl: string
}

export type EstadoTarea = 'pendiente' | 'en_curso' | 'bloqueada' | 'revision' | 'hecha'

export interface ItemChecklist {
  id: string
  texto: string
  hecho: boolean
}

export interface Tarea {
  id: string
  titulo: string
  descripcion: string
  proyectoId: string | null
  /** Apartado del proyecto al que pertenece (id dentro de `Proyecto.apartados`). */
  apartadoId: string | null
  objetivoId: string | null
  asignadoId: string | null
  creadoPorId: string
  estado: EstadoTarea
  prioridad: Prioridad
  /** Fecha de inicio prevista YYYY-MM-DD (para Gantt y calendario). */
  inicio: string | null
  /** Fecha de vencimiento YYYY-MM-DD. */
  vence: string | null
  /** Tarea padre: si tiene valor, esta es una subtarea. */
  padreId: string | null
  estimadoH: number | null
  realH: number | null
  /** Posición dentro de su columna del tablero. */
  orden: number
  /** Posición dentro de la lista «Mi día» / To Do del asignado. */
  ordenTodo: number
  miDia: boolean
  importante: boolean
  /** To Do personal: no cuenta para el proyecto ni para el equipo. */
  personal: boolean
  /** Lista propia del To Do (todo/listas.ts) en la que está; las compartidas la ven todos sus miembros. */
  listaId?: string | null
  etiquetas: string[]
  checklist: ItemChecklist[]
  creadoEl: string
  completadoEl: string | null
}

// ─────────────────────────────────────────────── reuniones

export type EstadoReunion = 'pendiente' | 'celebrada' | 'cancelada'
export type EstadoTema = 'pendiente' | 'tratado' | 'aplazado'

/** Un punto del orden del día. Viaja siempre con su reunión. */
export interface TemaReunion {
  id: string
  texto: string
  estado: EstadoTema
  /** Qué se decidió. Es lo que queda cuando la reunión termina. */
  notas: string
}

export interface Reunion {
  id: string
  titulo: string
  /** Fecha y hora de inicio, en ISO. */
  fecha: string
  duracionMin: number
  /** Sala, enlace de Teams o lo que sea. */
  lugar: string
  estado: EstadoReunion
  notas: string
  temas: TemaReunion[]
  asistentesIds: string[]
  proyectoId: string | null
  organizaId: string | null
  /** Id del evento en el calendario de Outlook, si está sincronizada. */
  eventoId: string | null
  /** Reunión con un cliente potencial o una cuenta del CRM. */
  potencialId?: string | null
  cuentaId?: string | null
  tipo?: TipoReunion
  /** Correos de los asistentes de fuera del equipo, separados por punto y coma. */
  asistentesExternos?: string
  enlaceTeams?: string
  /** Grabación o transcripción que deja Teams. */
  grabacion?: string
  /** Resumen y acuerdos: lo que queda de la reunión. */
  resumen?: string
  creadoEl: string
}

/** Para qué es la reunión con el cliente. Vacío = sin tipo. */
export type TipoReunion = '' | 'auditoria' | 'propuesta' | 'seguimiento' | 'arranque' | 'interna'

export const ETIQUETA_TIPO_REUNION: Record<TipoReunion, string> = {
  '': 'Sin tipo',
  auditoria: 'Auditoría',
  propuesta: 'Presentación de propuesta',
  seguimiento: 'Seguimiento',
  arranque: 'Arranque de proyecto',
  interna: 'Interna',
}

export const ETIQUETA_ESTADO_REUNION: Record<EstadoReunion, string> = {
  pendiente: 'Pendiente',
  celebrada: 'Celebrada',
  cancelada: 'Cancelada',
}

export const ETIQUETA_ESTADO_TEMA: Record<EstadoTema, string> = {
  pendiente: 'Sin tratar',
  tratado: 'Tratado',
  aplazado: 'Aplazado',
}

// ─────────────────────────────────────────────── vistas guardadas

export type TipoVista = 'tablero' | 'lista' | 'calendario' | 'gantt'
export type AgruparPor = 'ninguno' | 'estado' | 'proyecto' | 'asignado' | 'prioridad' | 'objetivo'
export type OrdenarPor = 'orden' | 'vence' | 'prioridad' | 'titulo' | 'creadoEl'
export type ColumnaLista = 'proyecto' | 'asignado' | 'estado' | 'prioridad' | 'inicio' | 'vence' | 'objetivo' | 'etiquetas' | 'subtareas' | 'creadoEl'

export interface FiltrosVista {
  texto: string
  proyectoId: string | null
  asignadoId: string | null
  estados: EstadoTarea[]
  prioridades: Prioridad[]
  ocultarHechas: boolean
  soloMias: boolean
  mostrarSubtareas: boolean
}

export interface Vista {
  id: string
  nombre: string
  tipo: TipoVista
  /** null = vista compartida por todo el equipo. */
  miembroId: string | null
  filtros: FiltrosVista
  agrupar: AgruparPor
  ordenar: OrdenarPor
  ordenDesc: boolean
  columnas: ColumnaLista[]
  /** Escala del Gantt / calendario. */
  escala: 'dia' | 'semana' | 'mes'
  esPredeterminada: boolean
  creadoEl: string
}

export const FILTROS_VACIOS: FiltrosVista = {
  texto: '', proyectoId: null, asignadoId: null, estados: [], prioridades: [], ocultarHechas: false, soloMias: false, mostrarSubtareas: false,
}

export const COLUMNAS_LISTA: { id: ColumnaLista; nombre: string }[] = [
  { id: 'proyecto', nombre: 'Proyecto' }, { id: 'asignado', nombre: 'Asignada a' }, { id: 'estado', nombre: 'Estado' },
  { id: 'prioridad', nombre: 'Prioridad' }, { id: 'inicio', nombre: 'Inicio' }, { id: 'vence', nombre: 'Vence' },
  { id: 'objetivo', nombre: 'Objetivo' },
  { id: 'etiquetas', nombre: 'Etiquetas' }, { id: 'subtareas', nombre: 'Subtareas' }, { id: 'creadoEl', nombre: 'Creada' },
]

export type EntidadActividad = 'objetivo' | 'tarea' | 'semana' | 'proyecto'

export interface Actividad {
  id: string
  entidad: EntidadActividad
  entidadId: string
  autorId: string
  fecha: string
  tipo: 'comentario' | 'cambio'
  texto: string
}

// ─────────────────────────────────────────────── etiquetas y catálogos

export const ETIQUETA_ESTADO_TAREA: Record<EstadoTarea, string> = {
  pendiente: 'Por hacer',
  en_curso: 'En curso',
  bloqueada: 'Bloqueada',
  revision: 'En revisión',
  hecha: 'Hecha',
}

export const ORDEN_ESTADOS_TAREA: EstadoTarea[] = ['pendiente', 'en_curso', 'bloqueada', 'revision', 'hecha']

export const ETIQUETA_ESTADO_OBJETIVO: Record<EstadoObjetivo, string> = {
  pendiente: 'Pendiente',
  cumplido: 'Cumplido',
}

export const ETIQUETA_PRIORIDAD: Record<Prioridad, string> = {
  alta: 'Alta',
  media: 'Media',
  baja: 'Baja',
}

export const ETIQUETA_ESTADO_PROYECTO: Record<EstadoProyecto, string> = {
  activo: 'Activo',
  pausado: 'En pausa',
  cerrado: 'Cerrado',
}

// ─────────────────────────────────────────────── contenido de redes

export type CanalContenido = 'youtube' | 'linkedin' | 'instagram' | 'tiktok' | 'blog' | 'newsletter' | 'x'
export type EstadoContenido = 'idea' | 'guion' | 'produccion' | 'listo' | 'publicado'
/** Lo que opina el equipo de una idea. `null` = todavía nadie la ha valorado. */
export type Valoracion = 'favorita' | 'gusta' | 'nogusta' | 'descartada'
export type FormatoContenido = 'post' | 'carrusel' | 'corto' | 'largo' | 'directo' | 'webinar' | 'newsletter'

/** Perfil que no es de una persona: la página de empresa de locodea. */
export const PERFIL_LOCODEA = 'locodea'

/** Una pieza de contenido: un vídeo, un post, una newsletter. */
export interface Contenido {
  id: string
  titulo: string
  /** Canal principal: siempre el primero de `canales`. */
  canal: CanalContenido
  /** Todos los canales en los que sale (p. ej. LinkedIn y YouTube). */
  canales: CanalContenido[]
  estado: EstadoContenido
  /** Día en que se publica o se quiere publicar. Vacío = todavía sin fecha. */
  fecha: string | null
  /** Guion, ideas, enlaces de referencia. */
  notas: string
  /** URL de la pieza ya publicada, una por canal. */
  enlaces: Partial<Record<CanalContenido, string>>
  /** Quién lo hace. El primero es el responsable (`responsableId`). */
  asignadosIds: string[]
  responsableId: string | null
  /** Dónde se publica: `PERFIL_LOCODEA` (página de empresa) o el id de un miembro. Vacío = sin decidir. */
  perfil: string | null
  /** Está en el plan de trabajo: lo vamos a hacer, no es solo una idea del banco. */
  enPlan: boolean
  proyectoId: string | null
  /** Favorita, me gusta, no me convence o descartada. */
  valoracion: Valoracion | null
  formato: FormatoContenido | null
  /** Serie o bloque al que pertenece (p. ej. «Una app en 60 segundos»). */
  serie: string
  /** Tecnologías con las que se hace, separadas por comas. */
  tecnologias: string
  /** Desarrollo de la carpeta de locodea. en el que se basa. */
  origen: string
  creadoEl: string
}

export const ETIQUETA_VALORACION: Record<Valoracion, string> = {
  favorita: 'Favorita',
  gusta: 'Me gusta',
  nogusta: 'No me convence',
  descartada: 'Descartada',
}
export const VALORACIONES: Valoracion[] = ['favorita', 'gusta', 'nogusta', 'descartada']

export const ETIQUETA_FORMATO: Record<FormatoContenido, string> = {
  post: 'Post',
  carrusel: 'Carrusel',
  corto: 'Vídeo corto',
  largo: 'Vídeo largo',
  directo: 'Directo',
  webinar: 'Webinar',
  newsletter: 'Newsletter',
}
export const FORMATOS: FormatoContenido[] = ['post', 'carrusel', 'corto', 'largo', 'directo', 'webinar', 'newsletter']

/** Separa el texto de tecnologías en etiquetas limpias. */
export const listaTecnologias = (t: string): string[] => t.split(',').map(x => x.trim()).filter(Boolean)

export const ETIQUETA_CANAL: Record<CanalContenido, string> = {
  youtube: 'YouTube',
  linkedin: 'LinkedIn',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  blog: 'Blog',
  newsletter: 'Newsletter',
  x: 'X',
}

/** Color de cada canal, dentro de la paleta Bronce. */
export const COLOR_CANAL: Record<CanalContenido, string> = {
  youtube: '#C4302B',
  linkedin: '#0A66C2',
  instagram: '#C13584',
  tiktok: '#1B1816',
  blog: '#9D6743',
  newsletter: '#0E7C5B',
  x: '#4A4340',
}

export const ETIQUETA_ESTADO_CONTENIDO: Record<EstadoContenido, string> = {
  idea: 'Idea',
  guion: 'Guion',
  produccion: 'Producción',
  listo: 'Listo',
  publicado: 'Publicado',
}

/** Orden natural del avance, para recorrerlo con un clic. */
export const ORDEN_ESTADOS_CONTENIDO: EstadoContenido[] = ['idea', 'guion', 'produccion', 'listo', 'publicado']

export const CANALES: CanalContenido[] = ['youtube', 'linkedin', 'instagram', 'tiktok', 'blog', 'newsletter', 'x']

/** Cambia los canales manteniendo `canal` (el principal) al día. Nunca deja la pieza sin canal. */
export function conCanales<T extends Pick<Contenido, 'canal' | 'canales'>>(p: T, canales: CanalContenido[]): T {
  const cs = canales.length ? canales : [p.canal]
  return { ...p, canales: cs, canal: cs[0] }
}

/** Cambia quién lo hace manteniendo `responsableId` (el primero) al día. */
export function conAsignados<T extends Pick<Contenido, 'asignadosIds' | 'responsableId'>>(p: T, ids: string[]): T {
  return { ...p, asignadosIds: ids, responsableId: ids[0] ?? null }
}

// ─────────────────────────────────────────────── skills y agentes de IA

export type TipoRecursoIA = 'skill' | 'agente' | 'prompt' | 'flujo'
export type PlataformaIA = 'claude' | 'copilot_studio' | 'copilot_m365' | 'chatgpt' | 'power_automate' | 'otra'
export type EstadoRecursoIA = 'idea' | 'desarrollo' | 'uso' | 'retirado'

/**
 * Una skill, un agente, un prompt o un flujo de IA que el equipo ha hecho o
 * usa. El catálogo existe para que nadie rehaga lo que ya existe: qué hace,
 * cómo se invoca, dónde vive y a quién preguntar.
 */
export interface RecursoIA {
  id: string
  nombre: string
  tipo: TipoRecursoIA
  plataforma: PlataformaIA
  estado: EstadoRecursoIA
  /** Qué hace y cuándo conviene usarlo. */
  descripcion: string
  /** Cómo se invoca: comando, disparador, frase de ejemplo. */
  comoUsar: string
  /** Dónde vive: ruta de la skill, URL del agente, repositorio. */
  enlace: string
  responsableId: string | null
  proyectoId: string | null
  creadoEl: string
}

export const ETIQUETA_TIPO_IA: Record<TipoRecursoIA, string> = {
  skill: 'Skill', agente: 'Agente', prompt: 'Prompt', flujo: 'Flujo',
}

export const ETIQUETA_PLATAFORMA_IA: Record<PlataformaIA, string> = {
  claude: 'Claude',
  copilot_studio: 'Copilot Studio',
  copilot_m365: 'Microsoft 365 Copilot',
  chatgpt: 'ChatGPT',
  power_automate: 'Power Automate',
  otra: 'Otra',
}

export const ETIQUETA_ESTADO_IA: Record<EstadoRecursoIA, string> = {
  idea: 'Idea', desarrollo: 'En desarrollo', uso: 'En uso', retirado: 'Retirado',
}

export const TIPOS_IA: TipoRecursoIA[] = ['skill', 'agente', 'prompt', 'flujo']
export const PLATAFORMAS_IA: PlataformaIA[] = ['claude', 'copilot_studio', 'copilot_m365', 'chatgpt', 'power_automate', 'otra']
export const ESTADOS_IA: EstadoRecursoIA[] = ['idea', 'desarrollo', 'uso', 'retirado']
