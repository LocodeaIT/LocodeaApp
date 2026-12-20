/**
 * Contrato de acceso a datos de Marketing. Como en ../propuestas/repo.ts: el
 * repositorio de demostración (demo.ts) guarda en el navegador y el de
 * Dataverse (dataverse.ts) usa loc_campana, loc_campanaempresa y loc_campanacorreo.
 */
import type { Campana, CorreoCampana, EmpresaCampana } from './types'

export interface MarketingRepositorio {
  cargar(): Promise<{ campanas: Campana[]; empresas: EmpresaCampana[]; correos: CorreoCampana[] }>
  guardarCampana(c: Campana): Promise<void>
  guardarEmpresa(e: EmpresaCampana): Promise<void>
  /** Solo las columnas que cambian, para no pisar lo que escribe Power Automate. */
  actualizarEmpresa(id: string, cambios: Partial<EmpresaCampana>): Promise<void>
  guardarCorreo(c: CorreoCampana): Promise<void>
  actualizarCorreo(id: string, cambios: Partial<CorreoCampana>): Promise<void>
  borrarEmpresa(id: string): Promise<void>
}
