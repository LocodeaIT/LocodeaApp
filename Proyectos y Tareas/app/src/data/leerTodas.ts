/**
 * Lee una tabla entera de Dataverse, página a página.
 *
 * La biblioteca de Power Apps devuelve como mucho 500 filas por petición aunque
 * se pida `top: 5000`: el resto llega con el `skipToken` de la respuesta. Sin
 * seguirlo, lo que pasa de 500 no se ve y nada avisa.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
interface Pagina { success?: boolean; data?: unknown; error?: unknown; skipToken?: string }

/** Freno por si el servidor repitiera siempre la misma página (100 × 500 filas). */
const MAXIMO_PAGINAS = 100

export async function leerTodas(pedir: (o: { skipToken?: string; select?: string[] }) => Promise<Pagina>, donde: string, select?: string[]): Promise<any[]> {
  const filas: any[] = []
  let skipToken: string | undefined
  for (let n = 0; n < MAXIMO_PAGINAS; n++) {
    const r = await pedir({ ...(select ? { select } : {}), ...(skipToken ? { skipToken } : {}) })
    if (r?.success === false) throw r.error instanceof Error ? r.error : new Error(`Dataverse falló al ${donde}`)
    if (Array.isArray(r?.data)) filas.push(...r.data)
    if (!r?.skipToken) return filas
    if (r.skipToken === skipToken) break
    skipToken = r.skipToken
  }
  throw new Error(`No se pudo terminar de ${donde}: hay más filas de las que se han podido leer.`)
}
