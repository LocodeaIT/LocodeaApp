/**
 * Acceso genérico a una tabla de Dataverse con el cliente de Power Apps, para
 * las tablas que todavía no tienen su servicio generado (las listas del To Do y
 * el Portfolio). Hace lo mismo que los servicios de `generated/`: cuando la
 * tabla se añade como fuente de datos (`pa app add data-source`) su entrada ya
 * viene en dataSourcesInfo y la de aquí no estorba.
 */
import { getClient, type IOperationResult } from '@microsoft/power-apps/data'
import { dataSourcesInfo } from '../../.power/schemas/appschemas/dataSourcesInfo'
import type { IGetAllOptions, IGetOptions } from '../generated/models/CommonModels'

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ServicioTabla {
  create(r: any): Promise<IOperationResult<any>>
  update(id: string, r: any): Promise<IOperationResult<any>>
  delete(id: string): Promise<void>
  get(id: string, o?: IGetOptions): Promise<IOperationResult<any>>
  getAll(o?: IGetAllOptions): Promise<IOperationResult<any[]>>
}

export function servicioTabla(conjunto: string, clave: string): ServicioTabla {
  const info = { ...dataSourcesInfo, [conjunto]: (dataSourcesInfo as any)[conjunto] ?? { tableId: '', version: '', primaryKey: clave, dataSourceType: 'Dataverse', apis: {} } }
  const cliente = getClient(info as typeof dataSourcesInfo)
  return {
    create: r => cliente.createRecordAsync<any, any>(conjunto, r),
    update: (id, r) => cliente.updateRecordAsync<any, any>(conjunto, id, r),
    delete: async id => { await cliente.deleteRecordAsync(conjunto, id) },
    get: (id, o) => cliente.retrieveRecordAsync<any>(conjunto, id, o),
    getAll: o => cliente.retrieveMultipleRecordsAsync<any>(conjunto, o),
  }
}
