/**
 * Repositorio de Marketing sobre Dataverse (scripts/marketing-esquema.mjs).
 *
 * Mismas reglas que ../propuestas/dataverse.ts: el id es el GUID de la fila y
 * se manda como clave al crear; los catálogos son columnas Choice (4120007xx);
 * las búsquedas se leen de `_loc_x_value` y se escriben con `loc_X@odata.bind`.
 *
 * Power Automate escribe en las mismas filas (estado del correo, ids de
 * Outlook, respuesta), así que los cambios se mandan columna a columna con
 * `actualizar…` en vez de reescribir la fila entera.
 */
import { Loc_campanasService } from '../generated/services/Loc_campanasService'
import { Loc_campanaempresasService } from '../generated/services/Loc_campanaempresasService'
import { Loc_campanacorreosService } from '../generated/services/Loc_campanacorreosService'
import { leerTodas } from '../data/leerTodas'
import type { MarketingRepositorio } from './repo'
import type { Campana, CanalPermiso, CorreoCampana, EmpresaCampana, EstadoCorreo, Fase, ModoSalida, ReglasEnvio } from './types'
import { REGLAS_DEFECTO } from './types'

// ─────────────────────────────────────────────── choices (mismos valores que scripts/marketing-esquema.mjs)

const MODO: Record<ModoSalida, number> = { borradores: 412000720, real: 412000721 }
const FASE: Record<Fase, number> = {
  cargada: 412000730, investigada: 412000731, propuesta: 412000732, permiso: 412000733, secuencia: 412000734,
  respondio: 412000735, reunion: 412000736, cliente: 412000737, noInteresa: 412000738, noContactar: 412000739,
}
const CANAL: Record<CanalPermiso, number> = { linkedin: 412000740, llamada: 412000741, visita: 412000742, nosEscribio: 412000743, evento: 412000744, cliente: 412000745 }
const ESTADO: Record<EstadoCorreo, number> = { esperando: 412000750, programado: 412000751, borrador: 412000752, enviado: 412000753, cancelado: 412000754, error: 412000755 }
const CAMPANA_ACTIVA = 412000700
const CAMPANA_CERRADA = 412000701

const inverso = <K extends string>(m: Record<K, number>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [v, k])) as Record<number, K>
const DE_MODO = inverso(MODO)
const DE_FASE = inverso(FASE)
const DE_CANAL = inverso(CANAL)
const DE_ESTADO = inverso(ESTADO)

/* eslint-disable @typescript-eslint/no-explicit-any */
type Fila = any
interface Resultado { success?: boolean; data?: unknown; error?: unknown }

function comprobar<T extends Resultado>(r: T, donde: string): T {
  if (r && r.success === false) {
    const e = r.error
    throw e instanceof Error ? e : new Error(`Dataverse falló al ${donde}`)
  }
  return r
}
const ref = (conjunto: string, id: string | null | undefined): string | null => (id ? `/${conjunto}(${id})` : null)
const txt = (v: unknown): string => (v === undefined || v === null ? '' : String(v))
const nulo = (v: unknown): string | null => (v ? String(v) : null)
const numero = (v: unknown): number | null => (v === undefined || v === null || v === '' ? null : Number(v))
const soloFecha = (v: unknown): string | null => (v ? String(v).slice(0, 10) : null)

function leerReglas(v: unknown): ReglasEnvio {
  try { return { ...REGLAS_DEFECTO, ...(v ? JSON.parse(String(v)) : {}) } } catch { return { ...REGLAS_DEFECTO } }
}

// ─────────────────────────────────────────────── lectura y escritura

const leerCampana = (f: Fila): Campana => ({
  id: f.loc_campanaid, nombre: txt(f.loc_nombre), descripcion: txt(f.loc_descripcion), enMarcha: !!f.loc_enmarcha,
  modo: DE_MODO[f.loc_modo] ?? 'borradores', remitente: txt(f.loc_remitente) || 'info@locodea.com', reglas: leerReglas(f.loc_config),
  activa: f.loc_estado !== CAMPANA_CERRADA,
})
const escribirCampana = (c: Campana) => ({
  loc_nombre: c.nombre.slice(0, 200), loc_descripcion: c.descripcion, loc_enmarcha: c.enMarcha, loc_modo: MODO[c.modo],
  loc_remitente: c.remitente.slice(0, 200), loc_config: JSON.stringify(c.reglas), loc_estado: c.activa ? CAMPANA_ACTIVA : CAMPANA_CERRADA,
})

export const leerEmpresa = (f: Fila): EmpresaCampana => ({
  id: f.loc_campanaempresaid, campanaId: f._loc_campana_value ?? null, empresa: txt(f.loc_empresa), web: txt(f.loc_web), sector: txt(f.loc_sector),
  municipio: txt(f.loc_municipio), empleados: numero(f.loc_empleados), contacto: txt(f.loc_contacto), cargo: txt(f.loc_cargo), correo: txt(f.loc_correo),
  telefono: txt(f.loc_telefono), linkedin: txt(f.loc_linkedin), fase: DE_FASE[f.loc_fase] ?? 'cargada', puntuacion: numero(f.loc_puntuacion),
  senales: txt(f.loc_senales), investigacion: txt(f.loc_investigacion), tipoPropuesta: txt(f.loc_tipopropuesta), tituloPropuesta: txt(f.loc_titulopropuesta),
  propuestaUrl: txt(f.loc_propuestaurl), tienePdf: !!f.loc_propuestapdf, maquetaUrl: txt(f.loc_maquetaurl), mensajePermiso: txt(f.loc_mensajepermiso), guion: txt(f.loc_guion),
  permisoCanal: DE_CANAL[f.loc_permisocanal] ?? null, permisoFecha: soloFecha(f.loc_permisofecha), permisoNota: txt(f.loc_permisonota),
  fechaRespuesta: nulo(f.loc_fecharespuesta), respuesta: txt(f.loc_respuesta), notas: txt(f.loc_notas), creadoEl: txt(f.createdon),
})

/** Columna de Dataverse de cada campo de la empresa (para mandar solo lo que cambia). */
function columnasEmpresa(e: Partial<EmpresaCampana>): Record<string, unknown> {
  const m: Record<string, unknown> = {}
  const pon = (k: keyof EmpresaCampana, col: string, v: (x: any) => unknown = x => x) => { if (k in e) m[col] = v((e as any)[k]) }
  pon('empresa', 'loc_empresa', x => String(x).slice(0, 200)); pon('web', 'loc_web', x => String(x).slice(0, 300)); pon('sector', 'loc_sector', x => String(x).slice(0, 300))
  pon('municipio', 'loc_municipio', x => String(x).slice(0, 100)); pon('empleados', 'loc_empleados'); pon('contacto', 'loc_contacto', x => String(x).slice(0, 200))
  pon('cargo', 'loc_cargo', x => String(x).slice(0, 200)); pon('correo', 'loc_correo', x => String(x).slice(0, 200)); pon('telefono', 'loc_telefono', x => String(x).slice(0, 50))
  pon('linkedin', 'loc_linkedin', x => String(x).slice(0, 300)); pon('fase', 'loc_fase', x => FASE[x as Fase]); pon('puntuacion', 'loc_puntuacion')
  pon('senales', 'loc_senales'); pon('investigacion', 'loc_investigacion'); pon('tipoPropuesta', 'loc_tipopropuesta', x => String(x).slice(0, 100))
  pon('tituloPropuesta', 'loc_titulopropuesta', x => String(x).slice(0, 300)); pon('propuestaUrl', 'loc_propuestaurl', x => String(x).slice(0, 500))
  pon('maquetaUrl', 'loc_maquetaurl', x => String(x).slice(0, 500)); pon('mensajePermiso', 'loc_mensajepermiso'); pon('guion', 'loc_guion')
  pon('permisoCanal', 'loc_permisocanal', x => (x ? CANAL[x as CanalPermiso] : null)); pon('permisoFecha', 'loc_permisofecha'); pon('permisoNota', 'loc_permisonota')
  pon('fechaRespuesta', 'loc_fecharespuesta'); pon('respuesta', 'loc_respuesta'); pon('notas', 'loc_notas')
  if ('campanaId' in e) m['loc_Campana@odata.bind'] = ref('loc_campanas', e.campanaId)
  return m
}

export const leerCorreo = (f: Fila): CorreoCampana => ({
  id: f.loc_campanacorreoid, empresaId: f._loc_campanaempresa_value ?? '', campanaId: f._loc_campana_value ?? null, paso: numero(f.loc_paso) ?? 1, // el 0 es la pregunta: no vale «|| 1»
 
  diasTras: Number(f.loc_diastras) || 0, asunto: txt(f.loc_asunto), cuerpo: txt(f.loc_cuerpo), para: txt(f.loc_para), nombrePara: txt(f.loc_nombrepara),
  estado: DE_ESTADO[f.loc_estadocorreo] ?? 'esperando', programadoPara: nulo(f.loc_programadopara), enviadoEl: nulo(f.loc_enviadoel),
  conversacionId: txt(f.loc_conversacionid), error: txt(f.loc_error),
})

function columnasCorreo(c: Partial<CorreoCampana>): Record<string, unknown> {
  const m: Record<string, unknown> = {}
  const pon = (k: keyof CorreoCampana, col: string, v: (x: any) => unknown = x => x) => { if (k in c) m[col] = v((c as any)[k]) }
  pon('paso', 'loc_paso'); pon('diasTras', 'loc_diastras'); pon('asunto', 'loc_asunto', x => String(x).slice(0, 300)); pon('cuerpo', 'loc_cuerpo')
  pon('para', 'loc_para', x => String(x).slice(0, 200)); pon('nombrePara', 'loc_nombrepara', x => String(x).slice(0, 200))
  pon('estado', 'loc_estadocorreo', x => ESTADO[x as EstadoCorreo]); pon('programadoPara', 'loc_programadopara'); pon('enviadoEl', 'loc_enviadoel')
  pon('error', 'loc_error')
  if ('empresaId' in c) m['loc_CampanaEmpresa@odata.bind'] = ref('loc_campanaempresas', c.empresaId)
  if ('campanaId' in c) m['loc_Campana@odata.bind'] = ref('loc_campanas', c.campanaId)
  return m
}

// ─────────────────────────────────────────────── repositorio

/** Lo que se pide de cada tabla: justo lo que leen leerEmpresa y leerCorreo (hay prueba). Sin esto son varios MB de más. */
export const COLUMNAS_EMPRESA = [
  'loc_campanaempresaid', '_loc_campana_value', 'loc_empresa', 'loc_web', 'loc_sector', 'loc_municipio', 'loc_empleados', 'loc_contacto',
  'loc_cargo', 'loc_correo', 'loc_telefono', 'loc_linkedin', 'loc_fase', 'loc_puntuacion', 'loc_senales', 'loc_investigacion', 'loc_tipopropuesta',
  'loc_titulopropuesta', 'loc_propuestaurl', 'loc_propuestapdf', 'loc_maquetaurl', 'loc_mensajepermiso', 'loc_guion', 'loc_permisocanal',
  'loc_permisofecha', 'loc_permisonota', 'loc_fecharespuesta', 'loc_respuesta', 'loc_notas', 'createdon',
]
export const COLUMNAS_CORREO = [
  'loc_campanacorreoid', '_loc_campanaempresa_value', '_loc_campana_value', 'loc_paso', 'loc_diastras', 'loc_asunto', 'loc_cuerpo', 'loc_para',
  'loc_nombrepara', 'loc_estadocorreo', 'loc_programadopara', 'loc_enviadoel', 'loc_conversacionid', 'loc_error',
]

const conocidas = { campanas: new Set<string>(), empresas: new Set<string>(), correos: new Set<string>() }

export const marketingRepoDataverse: MarketingRepositorio = {
  async cargar() {
    // página a página: con cientos de empresas y cuatro correos cada una se pasa de las 500 filas por petición
    const [fc, fe, fk] = await Promise.all([
      leerTodas(o => Loc_campanasService.getAll(o), 'leer las campañas'),
      leerTodas(o => Loc_campanaempresasService.getAll(o), 'leer las empresas de campaña', COLUMNAS_EMPRESA),
      leerTodas(o => Loc_campanacorreosService.getAll(o), 'leer los correos de campaña', COLUMNAS_CORREO),
    ])
    const campanas = fc.map(leerCampana)
    const empresas = fe.map(leerEmpresa)
    const correos = fk.map(leerCorreo)
    campanas.forEach(c => conocidas.campanas.add(c.id))
    empresas.forEach(e => conocidas.empresas.add(e.id))
    correos.forEach(c => conocidas.correos.add(c.id))
    return { campanas, empresas, correos }
  },

  async guardarCampana(c) {
    if (conocidas.campanas.has(c.id)) comprobar(await Loc_campanasService.update(c.id, escribirCampana(c) as any), 'guardar la campaña')
    else {
      comprobar(await Loc_campanasService.create({ ...escribirCampana(c), loc_campanaid: c.id, statecode: 0 } as any), 'crear la campaña')
      conocidas.campanas.add(c.id)
    }
  },

  async guardarEmpresa(e) {
    const { id, creadoEl: _c, ...resto } = e
    if (conocidas.empresas.has(id)) comprobar(await Loc_campanaempresasService.update(id, columnasEmpresa(resto) as any), 'guardar la empresa')
    else {
      comprobar(await Loc_campanaempresasService.create({ ...columnasEmpresa(resto), loc_campanaempresaid: id, statecode: 0 } as any), 'crear la empresa')
      conocidas.empresas.add(id)
    }
  },

  async actualizarEmpresa(id, cambios) {
    comprobar(await Loc_campanaempresasService.update(id, columnasEmpresa(cambios) as any), 'actualizar la empresa')
  },

  async guardarCorreo(c) {
    const { id, ...resto } = c
    if (conocidas.correos.has(id)) comprobar(await Loc_campanacorreosService.update(id, columnasCorreo(resto) as any), 'guardar el correo')
    else {
      comprobar(await Loc_campanacorreosService.create({ ...columnasCorreo(resto), loc_campanacorreoid: id, statecode: 0 } as any), 'crear el correo')
      conocidas.correos.add(id)
    }
  },

  async actualizarCorreo(id, cambios) {
    comprobar(await Loc_campanacorreosService.update(id, columnasCorreo(cambios) as any), 'actualizar el correo')
  },

  async borrarEmpresa(id) {
    await Loc_campanaempresasService.delete(id)
    conocidas.empresas.delete(id)
  },
}
