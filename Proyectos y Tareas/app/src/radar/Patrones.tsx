/** Pestañas «Patrones» (qué se repite en lo que destaca) y «Creadores» (a quién seguir). */
import { useMemo } from 'react'
import { creadores, enlaceLinkedin, patrones } from './analisis'
import type { Lectura, Publicacion } from './types'
import { compacto, num } from './comunes'

/** Texto con **negritas**. */
const conNegrita = (t: string) => t.split('**').map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x))

export function Patrones({ lectura }: { lectura: Lectura }) {
  const { graficos, conclusiones } = useMemo(() => patrones(lectura), [lectura])
  return (
    <>
      <section className="tarjeta tinta rad-conclusiones">
        <h2>Qué copiar esta vez.</h2>
        <ul>{conclusiones.map(c => <li key={c}>{conNegrita(c)}</li>)}</ul>
      </section>
      <p className="rad-recuento">Interacciones de mediana: reacciones más dos veces los comentarios. El número pequeño es cuántas publicaciones hay en cada grupo.</p>
      <div className="rejilla dos">
        {graficos.map(g => {
          const max = Math.max(1, ...g.grupos.map(x => x.valor))
          return (
            <div key={g.titulo} className="tarjeta padded">
              <div className="tarjeta-cabecera"><h3>{g.titulo}</h3></div>
              {!g.grupos.length && <p className="rad-tenue">Hacen falta al menos cinco publicaciones por grupo.</p>}
              {g.grupos.map(x => (
                <div key={x.nombre} className="rad-barra">
                  <span className="rad-barra-nombre">{x.nombre} <small>{x.n}</small></span>
                  <span className="rad-barra-pista"><i style={{ width: `${(x.valor / max) * 100}%` }} /></span>
                  <span className="rad-barra-valor">{num(x.valor)}</span>
                </div>
              ))}
            </div>
          )
        })}
      </div>
    </>
  )
}

export function Creadores({ lectura, abrir }: { lectura: Lectura; abrir: (p: Publicacion) => void }) {
  const lista = useMemo(() => creadores(lectura.publicaciones).slice(0, 60), [lectura])
  return (
    <div className="tarjeta rad-tabla">
      <table className="tabla">
        <thead><tr><th>Creador</th><th>Tema principal</th><th className="num">Seguidores</th><th className="num">Publicaciones</th><th className="num">Interacciones</th><th>Su mejor publicación</th></tr></thead>
        <tbody>
          {lista.map(c => {
            const url = enlaceLinkedin(c.url)
            return (
              <tr key={c.slug}>
                <td className="rad-creador">{url ? <a href={url} target="_blank" rel="noopener noreferrer">{c.nombre}</a> : <b>{c.nombre}</b>}{c.titular && <small>{c.titular}</small>}</td>
                <td>{lectura.temas.find(t => t.id === c.tema)?.nombre ?? c.tema}</td>
                <td className="num">{compacto(c.seguidores)}</td>
                <td className="num">{c.n}</td>
                <td className="num">{num(c.total)}</td>
                <td><button className="rad-mejor" onClick={() => abrir(c.mejor)}>{c.mejor.gancho}</button></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
