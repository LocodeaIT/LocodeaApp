import { useMemo, useState, lazy, Suspense } from 'react'
import {
  BarChart3, Bot, CalendarDays, CalendarRange, Check, ChevronRight, ChevronsUpDown, FileText, FolderKanban, Handshake, Home, KanbanSquare, LogOut, Megaphone, Send,
  PanelLeftClose, PanelLeftOpen, RefreshCw, Search, Target, Users,
  Building2, MailCheck, Radar, TrendingUp, MessageSquareText,
} from 'lucide-react'
import { useApp, type Pantalla } from './store'
import { Avatar, Avisos, Confirmador, Desplegable } from './ui/basicos'
import { Logo, Wordmark } from './ui/Logo'
import { esVencida, lunesDe, hoy } from './domain/fechas'
import { NOMBRE_ROL } from './domain/types'
import { useCrm } from './crm/contexto'
import { esPantallaCrm } from './crm/navegacion'
import { buscarEnCrm } from './crm/busqueda'
import { NavCrm, ResultadosCrm, migasCrm } from './crm/NavCrm'
import { esPantallaGestion } from './gestion/navegacion'
import { NavGestion, migasGestion } from './gestion/NavGestion'
import { esPantallaGestoria } from './gestoria/navegacion'
import { NavGestoria, migasGestoria } from './gestoria/NavGestoria'
import { esPantallaBoveda } from './boveda/navegacion'
import { NavBoveda, migasBoveda } from './boveda/NavBoveda'
// Carga diferida: cada pantalla es su propio paquete, asi el arranque no
// arrastra los graficos ni las vistas que todavia no se han abierto.
const Inicio = lazy(() => import('./screens/Inicio'))
const Objetivos = lazy(() => import('./screens/Objetivos'))
const Tareas = lazy(() => import('./screens/tareas/Tareas'))
const Proyectos = lazy(() => import('./screens/Proyectos'))
const Analisis = lazy(() => import('./screens/Analisis'))
const Informes = lazy(() => import('./screens/Informes'))
const Equipo = lazy(() => import('./screens/Equipo'))
const Reuniones = lazy(() => import('./screens/Reuniones'))
const CalendarioReuniones = lazy(() => import('./agenda/CalendarioReuniones'))
const PantallaCrm = lazy(() => import('./crm/screens/PantallaCrm'))
const PantallaGestion = lazy(() => import('./gestion/screens/PantallaGestion'))
const PantallaGestoria = lazy(() => import('./gestoria/screens/PantallaGestoria'))
const PantallaBoveda = lazy(() => import('./boveda/screens/PantallaBoveda'))
const PantallaPropuestas = lazy(() => import('./propuestas/screens/PantallaPropuestas'))
const PantallaMarketing = lazy(() => import('./marketing/screens/PantallaMarketing'))
const PantallaLinkedin = lazy(() => import('./marketing/screens/PantallaLinkedin'))
import { useMarketing } from './marketing/store'
import { faltaPara } from './marketing/calendario'
import { esLinkedin } from './marketing/types'
const PantallaTarifas = lazy(() => import('./tarifas/screens/PantallaTarifas'))
const PantallaPortfolio = lazy(() => import('./portfolio/PantallaPortfolio'))
const Contenido = lazy(() => import('./screens/Contenido'))
const PantallaRadar = lazy(() => import('./radar/PantallaRadar'))
const SkillsIA = lazy(() => import('./screens/SkillsIA'))
import Login from './screens/Login'
import { DetalleTarea } from './screens/DetalleTarea'
import { MiDiaFlotante } from './screens/MiDia'
import { SeccionNav, agruparPorSeccion } from './ui/SeccionNav'

const NAV: { id: Pantalla; nombre: string; icono: typeof Home; seccion?: string }[] = [
  { id: 'inicio', nombre: 'Inicio', icono: Home },
  { id: 'objetivos', nombre: 'Objetivos semanales', icono: Target, seccion: 'Equipo' },
  { id: 'tareas', nombre: 'Tareas', icono: KanbanSquare },
  { id: 'proyectos', nombre: 'Proyectos', icono: FolderKanban },
  { id: 'propuestas', nombre: 'Propuestas de clientes', icono: Handshake },
  { id: 'skills', nombre: 'Skills y agentes de IA', icono: Bot },
  { id: 'reuniones', nombre: 'Reuniones', icono: CalendarDays, seccion: 'Seguimiento' },
  { id: 'agenda', nombre: 'Calendario de reuniones', icono: CalendarRange },
  { id: 'contenido', nombre: 'Contenido', icono: Megaphone },
  { id: 'radar', nombre: 'Radar de contenido', icono: Radar },
  { id: 'analisis', nombre: 'Análisis', icono: BarChart3 },
  { id: 'informes', nombre: 'Informes', icono: FileText },
  { id: 'equipo', nombre: 'Equipo', icono: Users },
  { id: 'marketing', nombre: 'Campañas', icono: Send, seccion: 'Marketing' },
  { id: 'mk-empresas', nombre: 'Empresas a captar', icono: Building2 },
  { id: 'mk-permiso', nombre: 'Correos preparados', icono: MailCheck },
  { id: 'mk-resultados', nombre: 'Resultados', icono: TrendingUp },
  { id: 'mk-linkedin', nombre: 'LinkedIn', icono: MessageSquareText },
]

/** Cada apartado del grupo Marketing abre la misma pantalla en su pestaña. */
const PESTANA_MARKETING = { marketing: 'campana', 'mk-empresas': 'empresas', 'mk-permiso': 'permiso', 'mk-resultados': 'resultados' } as const
const esMarketing = (p: Pantalla): p is keyof typeof PESTANA_MARKETING => p in PESTANA_MARKETING

export default function App() {
  const { cargando, error, yo, datos, pantalla, setPantalla, entrarComo, salir, recargar } = useApp()
  const mk = useMarketing()
  const [colapsada, setColapsada] = useState(false)
  const [menu, setMenu] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [tareaAbierta, setTareaAbierta] = useState<string | null>(null)

  const contadores = useMemo(() => {
    if (!yo) return {} as Partial<Record<Pantalla, number>>
    const semana = datos.semanas.find(s => s.inicio === lunesDe(hoy()))
    const mios = semana ? datos.objetivos.filter(o => o.semanaId === semana.id && o.responsableId === yo.id && o.estado === 'pendiente').length : 0
    const vencidas = datos.tareas.filter(t => t.estado !== 'hecha' && esVencida(t.vence) && !t.personal && !t.padreId).length
    const deLinkedin = new Set(mk.campanas.filter(esLinkedin).map(c => c.id))
    const porMandar = mk.empresas.filter(e => e.campanaId && deLinkedin.has(e.campanaId) && e.fase === 'propuesta').length
    const porPedir = mk.empresas.filter(e => !(e.campanaId && deLinkedin.has(e.campanaId)) && e.fase === 'propuesta' && faltaPara(e, mk.correos).length).length
    return { objetivos: mios, tareas: vencidas, 'mk-permiso': porPedir, 'mk-linkedin': porMandar }
  }, [datos, yo, mk.empresas, mk.correos, mk.campanas])

  if (cargando) {
    return <div className="carga"><div className="interior"><div className="spinner" /><span>Cargando Locodea…</span></div></div>
  }
  if (error) {
    return <div className="carga"><div className="interior"><b>No se pudieron cargar los datos</b><span>{error}</span><button className="btn primario" onClick={() => void recargar()}>Reintentar</button></div></div>
  }
  if (!yo) return <Login />

  const pantallaActiva: Pantalla = pantalla === 'midia' ? 'inicio' : pantalla
  const Pantalla = esPantallaCrm(pantallaActiva) || esPantallaGestion(pantallaActiva) || esPantallaGestoria(pantallaActiva) || esPantallaBoveda(pantallaActiva) || pantallaActiva === 'propuestas' || pantallaActiva === 'tarifas' || pantallaActiva === 'portfolio' || esMarketing(pantallaActiva) || pantallaActiva === 'mk-linkedin' ? null : { inicio: Inicio, objetivos: Objetivos, tareas: Tareas, reuniones: Reuniones, agenda: CalendarioReuniones, contenido: Contenido, radar: PantallaRadar, skills: SkillsIA, proyectos: Proyectos, analisis: Analisis, informes: Informes, equipo: Equipo }[pantallaActiva]
  const migas = migasDe(pantallaActiva)

  return (
    <div className={`app ${colapsada ? 'plegada' : ''}`}>
      <aside className="lateral no-imprimir">
        <div className="lateral-marca">
          <button className="marca-boton" onClick={() => setPantalla('inicio')} title="Ir al inicio">
            <Wordmark producto="App" />
            {/* con el menú plegado no cabe la palabra: va el símbolo, como en los sitios cuadrados */}
            <Logo tamano={30} className="marca-simbolo" />
          </button>
        </div>

        <nav className="nav">
          {agruparPorSeccion(NAV).map(g => (
            <SeccionNav key={g.seccion || 'inicio'} nombre={g.seccion}>
              {g.items.map(n => (
                <button key={n.id} className={`nav-item ${pantallaActiva === n.id ? 'activo' : ''}`} onClick={() => setPantalla(n.id)} title={n.nombre}>
                  <n.icono size={18} /><span>{n.nombre}</span>
                  {!!contadores[n.id] && <span className={`contador ${n.id === 'tareas' ? 'gris' : ''}`}>{contadores[n.id]}</span>}
                </button>
              ))}
            </SeccionNav>
          ))}
          <NavCrm pantallaActiva={pantallaActiva} />
          <NavGestion pantallaActiva={pantallaActiva} />
          <NavGestoria pantallaActiva={pantallaActiva} />
          <NavBoveda pantallaActiva={pantallaActiva} />
        </nav>

        <div className="lateral-pie">
          <Desplegable abierto={menu} setAbierto={setMenu} boton={
            <button className="yo" onClick={() => setMenu(m => !m)} title="Cambiar de usuario o cerrar sesión">
              <Avatar miembro={yo} />
              <div className="yo-texto"><div className="yo-nombre">{yo.nombre}</div><div className="yo-cargo">{NOMBRE_ROL[yo.rol]}</div></div>
              <ChevronsUpDown size={15} className="yo-chev" />
            </button>
          }>
            <div className="cabecera-menu">Cambiar de usuario</div>
            {datos.miembros.filter(m => m.activo).map(m => (
              <button key={m.id} className={`item ${m.id === yo.id ? 'activo' : ''}`} onClick={() => { entrarComo(m.id); setMenu(false) }}>
                <Avatar miembro={m} tamano="pequeno" /><span style={{ flex: 1 }}>{m.nombre}</span>{m.id === yo.id && <Check size={14} />}
              </button>
            ))}
            <hr />
            <button className="item" onClick={() => { void recargar(); setMenu(false) }}><RefreshCw size={14} /> Recargar datos</button>
            <button className="item" onClick={() => { setMenu(false); salir() }}><LogOut size={14} /> Cerrar sesión</button>
          </Desplegable>
          <button className="nav-item plegar" onClick={() => setColapsada(c => !c)} title={colapsada ? 'Desplegar menú' : 'Plegar menú'}>
            {colapsada ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}<span>Plegar menú</span>
          </button>
        </div>
      </aside>

      <div className="principal">
        <header className="cabecera no-imprimir">
          <nav className="migas" aria-label="Estás en">
            {migas.seccion && <><span>{migas.seccion}</span><ChevronRight size={14} /></>}
            <b>{migas.nombre}</b>
          </nav>
          <div className="buscador">
            <Search size={16} />
            <input placeholder="Buscar tareas, objetivos, proyectos…" value={busqueda} onChange={e => setBusqueda(e.target.value)} />
            {busqueda.trim() && <ResultadosBusqueda texto={busqueda} onAbrirTarea={id => { setTareaAbierta(id); setBusqueda('') }} onIr={p => { setPantalla(p); setBusqueda('') }} />}
          </div>
        </header>

        <main className="contenido" key={pantallaActiva}>
          <Suspense fallback={<div className="carga"><div className="spinner" /></div>}>
            {Pantalla ? <Pantalla abrirTarea={setTareaAbierta} /> : esPantallaGestion(pantallaActiva) ? <PantallaGestion /> : esPantallaGestoria(pantallaActiva) ? <PantallaGestoria /> : esPantallaBoveda(pantallaActiva) ? <PantallaBoveda /> : pantallaActiva === 'propuestas' ? <PantallaPropuestas /> : esMarketing(pantallaActiva) ? <PantallaMarketing pestana={PESTANA_MARKETING[pantallaActiva]} /> : pantallaActiva === 'mk-linkedin' ? <PantallaLinkedin /> : pantallaActiva === 'tarifas' ? <PantallaTarifas /> : pantallaActiva === 'portfolio' ? <PantallaPortfolio /> : <PantallaCrm />}
          </Suspense>
        </main>
      </div>

      <MiDiaFlotante abrirTarea={setTareaAbierta} />
      {tareaAbierta && <DetalleTarea id={tareaAbierta} onCerrar={() => setTareaAbierta(null)} onAbrirOtra={setTareaAbierta} />}
      <Avisos />
      <Confirmador />
    </div>
  )
}

/** Sección y nombre de la pantalla activa, para las migas de la barra superior. */
function migasDe(id: Pantalla): { seccion?: string; nombre: string } {
  const crm = migasCrm(id)
  if (crm) return crm
  const gestion = migasGestion(id)
  if (gestion) return gestion
  const gestoria = migasGestoria(id)
  if (gestoria) return gestoria
  const boveda = migasBoveda(id)
  if (boveda) return boveda
  const i = NAV.findIndex(n => n.id === id)
  if (i < 0) return { nombre: 'Inicio' }
  const seccion = NAV.slice(0, i + 1).reverse().find(n => n.seccion)?.seccion
  return { seccion, nombre: NAV[i].nombre }
}

function ResultadosBusqueda({ texto, onAbrirTarea, onIr }: { texto: string; onAbrirTarea: (id: string) => void; onIr: (p: Pantalla) => void }) {
  const { datos, proyecto } = useApp()
  const q = texto.toLowerCase()
  const tareas = datos.tareas.filter(t => t.titulo.toLowerCase().includes(q)).slice(0, 6)
  const objetivos = datos.objetivos.filter(o => o.titulo.toLowerCase().includes(q)).slice(0, 4)
  const proyectos = datos.proyectos.filter(p => p.nombre.toLowerCase().includes(q) || p.cliente.toLowerCase().includes(q)).slice(0, 3)
  const crm = useCrm()
  const enCrm = crm.disponible ? buscarEnCrm(crm.datos, texto) : []
  return (
    <div className="menu-flotante" style={{ left: 0, right: 0, minWidth: 0 }}>
      {!tareas.length && !objetivos.length && !proyectos.length && !enCrm.length && <div className="item" style={{ color: 'var(--texto-3)' }}>Sin resultados</div>}
      {tareas.length > 0 && <div className="cabecera-menu">Tareas</div>}
      {tareas.map(t => <button key={t.id} className="item" onClick={() => onAbrirTarea(t.id)}><KanbanSquare size={14} /><span style={{ flex: 1 }}>{t.titulo}</span><small style={{ color: 'var(--texto-3)' }}>{proyecto(t.proyectoId)?.nombre}</small></button>)}
      {objetivos.length > 0 && <div className="cabecera-menu">Objetivos</div>}
      {objetivos.map(o => <button key={o.id} className="item" onClick={() => onIr('objetivos')}><Target size={14} /><span>{o.titulo}</span></button>)}
      {proyectos.length > 0 && <div className="cabecera-menu">Proyectos</div>}
      {proyectos.map(p => <button key={p.id} className="item" onClick={() => onIr('proyectos')}><i className="punto-proyecto" style={{ background: p.color }} /><span>{p.nombre}</span><small style={{ color: 'var(--texto-3)' }}>{p.cliente}</small></button>)}
      <ResultadosCrm resultados={enCrm} onElegido={onIr} />
    </div>
  )
}
