import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// DM Sans empaquetada: la CSP de las Code Apps solo admite fuentes propias,
// así que un <link> a Google Fonts no carga una vez publicada la app.
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/600.css'
import './bronce.css'
import './index.css'
import './vistas.css'
import './extras.css'
import './sistema.css'
import App from './App'
import { Proveedor } from './store'
import { repoDataverse } from './data/dataverse'
import { CrmProveedor } from './crm/store'
import { crmRepoDataverse } from './crm/dataverse'
import { GestionProveedor } from './gestion/store'
import { gestionRepoDataverse } from './gestion/dataverse'
import { GestoriaProveedor } from './gestoria/store'
import { gestoriaRepoDataverse } from './gestoria/dataverse'
import { BovedaProveedor } from './boveda/store'
import { bovedaRepoDataverse } from './boveda/dataverse'
import { PropuestasProveedor } from './propuestas/store'
import { propuestasRepoDataverse } from './propuestas/dataverse'
import { MarketingProveedor } from './marketing/store'
import { marketingRepoDataverse } from './marketing/dataverse'
import { TarifasProveedor } from './tarifas/store'
import { tarifasRepoDataverse } from './tarifas/dataverse'
import { AgendaProveedor } from './agenda/contexto'
import { fuenteOutlook } from './agenda/outlook'

/**
 * La app corre como Code App sobre Dataverse. Para trabajar el diseño en local
 * sin entorno, `VITE_DEMO=1 npm run dev` arranca con datos de ejemplo en el
 * navegador; ese repositorio se carga aparte y no viaja al paquete publicado.
 * El CRM sigue la misma regla: fuera de la demo usa sus tablas de Dataverse.
 */
const demo = import.meta.env.VITE_DEMO === '1'
const repo = demo ? (await import('./data/demo')).repoDemo : repoDataverse
const crmRepo = demo ? (await import('./crm/demo')).crmRepoDemo : crmRepoDataverse
const gestionRepo = demo ? (await import('./gestion/demo')).gestionRepoDemo : gestionRepoDataverse
const gestoriaRepo = demo ? (await import('./gestoria/demo')).gestoriaRepoDemo : gestoriaRepoDataverse
const bovedaRepo = demo ? (await import('./boveda/demo')).bovedaRepoDemo : bovedaRepoDataverse
// los calendarios de Outlook del equipo; en la demo, unos de ejemplo
const fuenteAgenda = demo ? (await import('./agenda/demo')).fuenteDemo : fuenteOutlook
const propuestasRepo = demo ? (await import('./propuestas/demo')).propuestasRepoDemo : propuestasRepoDataverse
const marketingRepo = demo ? (await import('./marketing/demo')).marketingRepoDemo : marketingRepoDataverse
const tarifasRepo = demo ? (await import('./tarifas/demo')).tarifasRepoDemo : tarifasRepoDataverse

if (demo) {
  avisarModoDemostracion()
} else {
  // Restos de la etapa en la que los datos vivían en el navegador.
  for (const clave of ['locodea.objetivos.v1', 'locodea.objetivos.v2', 'locodea.objetivos.v3', 'locodea.demo.v1', 'locodea.crm.demo.v1', 'locodea.gestion.demo.v1', 'locodea.gestoria.demo.v1', 'locodea.boveda.demo.v1', 'locodea.propuestas.demo.v1', 'locodea.propuestas.adjuntos.demo.v1', 'locodea.tarifas.demo.v1', 'locodea.marketing.demo.v1', 'locodea.portfolio.demo.v1', 'locodea.listas.demo.v1', 'locodea.gestion.saldo']) {
    try { localStorage.removeItem(clave) } catch { /* modo privado o sin permisos */ }
  }
}

/** Distintivo fijo para que nadie confunda los datos de ejemplo con los reales. */
function avisarModoDemostracion(): void {
  const aviso = document.createElement('div')
  aviso.textContent = 'Modo demostración · datos de ejemplo'
  aviso.title = 'Arrancado con VITE_DEMO=1. Sin esa variable, la app usa Dataverse.'
  Object.assign(aviso.style, {
    position: 'fixed', left: '14px', bottom: '14px',
    zIndex: '9999', padding: '6px 14px', borderRadius: '99px',
    background: 'var(--dark)', color: '#fff', fontSize: '12px', fontWeight: '500',
    boxShadow: 'var(--shadow-3)', pointerEvents: 'none', letterSpacing: '.01em',
  } satisfies Partial<CSSStyleDeclaration>)
  document.body.appendChild(aviso)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Proveedor repo={repo}>
      <CrmProveedor repo={crmRepo}>
        <GestionProveedor repo={gestionRepo}>
          <GestoriaProveedor repo={gestoriaRepo}>
            <BovedaProveedor repo={bovedaRepo}>
              <PropuestasProveedor repo={propuestasRepo}>
                <TarifasProveedor repo={tarifasRepo}>
                  <MarketingProveedor repo={marketingRepo}>
                    <AgendaProveedor fuente={fuenteAgenda}>
                      <App />
                    </AgendaProveedor>
                  </MarketingProveedor>
                </TarifasProveedor>
              </PropuestasProveedor>
            </BovedaProveedor>
          </GestoriaProveedor>
        </GestionProveedor>
      </CrmProveedor>
    </Proveedor>
  </StrictMode>,
)
