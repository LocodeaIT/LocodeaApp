/** Lectura inventada para la demostración local (VITE_DEMO=1): ningún autor es real. */
import type { IdeaRadar, Lectura, Publicacion } from './types'

const FORMATOS = { video: 'Vídeo', carrusel: 'Carrusel (PDF)', imagen: 'Imagen', texto: 'Solo texto' }
const PATRONES = { 'lo-construi': 'Lo he construido', novedad: 'Novedad de producto', cifra: 'Cifra concreta', pregunta: 'Pregunta directa' }
const TEMAS = [{ id: 'power-apps', nombre: 'Power Apps' }, { id: 'power-bi', nombre: 'Power BI y Fabric' }, { id: 'ia', nombre: 'IA' }]

export function lecturaDemo(): Lectura {
  const ahora = Date.now() - 8 * 864e5
  const hace = (dias: number) => new Date(ahora - dias * 864e5).toISOString()
  const formatos = Object.keys(FORMATOS), patrones = Object.keys(PATRONES)
  const publicaciones: Publicacion[] = Array.from({ length: 30 }, (_, i) => {
    const reacciones = Math.round(900 / (i + 1)) + 12, comentarios = Math.round(reacciones / 9)
    const patron = patrones[i % 4], tema = TEMAS[i % 3]
    return {
      id: `demo-${i + 1}`, url: 'https://www.linkedin.com/', gancho: `Publicación de ejemplo ${i + 1}: ${PATRONES[patron as keyof typeof PATRONES].toLowerCase()} con ${tema.nombre}.`,
      texto: `Publicación de ejemplo ${i + 1}: ${PATRONES[patron as keyof typeof PATRONES].toLowerCase()} con ${tema.nombre}.\n\nTexto inventado para la demostración. Aquí iría el resto de la publicación, con lo que se ve al pulsar «ver más».`,
      fecha: hace(0.5 + i * 0.42), autor: `Autora de ejemplo ${(i % 7) + 1}`, slugAutor: `ejemplo-${(i % 7) + 1}`, autorUrl: null, titularAutor: 'Perfil inventado',
      seguidores: 1500 * ((i % 7) + 1), reacciones, comentarios, interacciones: reacciones + 2 * comentarios, multiplo: i % 3 ? Math.round(60 / (i + 1)) / 10 : null,
      velocidad: Math.round(reacciones / (1 + i / 2)), tasa: 1.2, puntos: Math.max(8, 96 - i * 3), formato: formatos[i % 4], patron, tema: tema.id, temas: [tema.id],
      idioma: i % 3 ? 'en' : 'es', palabras: 40 + i * 12, comentariosDestacados: i ? [] : [{ autor: 'Lector de ejemplo', texto: '¿Cuánto se tarda en montar algo así?' }],
      motivos: [`${reacciones} reacciones y ${comentarios} comentarios`, 'gancho claro en la primera línea'],
      calco: { titulo: `Enseñar una app de ${tema.nombre} hecha en una tarde`, gancho: 'He montado una app para los partes de trabajo en una tarde. Antes eran dos horas a la semana.', formato: 'Vídeo corto (30–60 s)', estructura: ['Gancho con el tiempo que ahorra', 'Vídeo de la pantalla funcionando', 'Pregunta final'] },
    }
  })
  const idea = (n: number, x: Partial<IdeaRadar>): IdeaRadar => ({
    id: `demo-idea-${n}`, origen: 'seleccion', tema: 'power-apps', temaNombre: 'Power Apps', titulo: '', gancho: '', formato: 'Vídeo (45–60 s)', destino: 'Gancho de cliente', desarrollo: '',
    estructura: ['Gancho', 'Demostración', 'Pregunta final'], porQue: 'La publicación de referencia es la más comentada de la lectura.',
    referencias: [{ id: 'demo-1', url: 'https://www.linkedin.com/', autor: 'Autora de ejemplo 1', reacciones: 912, comentarios: 101 }], ...x,
  })
  return {
    fecha: new Date(ahora).toISOString(), ventanaDias: 14, ideasFecha: new Date(ahora).toISOString(), semillas: 60, temas: TEMAS, formatos: FORMATOS, patrones: PATRONES,
    ejecuciones: [{ fecha: new Date(ahora).toISOString(), duracionSeg: 811, rapido: false, perfilesLeidos: 27, publicaciones: 30, avisos: [] }],
    publicaciones,
    ideas: [
      idea(1, { titulo: 'El parte de trabajo que se rellena hablando', gancho: 'El encargado dicta el parte al salir de la obra. Cuando llega a la oficina ya está hecho.', desarrollo: 'App de móvil con dictado y firma del cliente.' }),
      idea(2, { titulo: 'Antes y ahora del informe de ventas', gancho: 'El mismo informe, antes y ahora: de una mañana a un clic.', formato: 'Carrusel en PDF (5 páginas)', tema: 'power-bi', temaNombre: 'Power BI y Fabric' }),
      idea(3, { origen: 'auto', titulo: 'Pregunta que señala el dolor', gancho: '¿Cuántas horas a la semana se os van en los presupuestos?', formato: 'Solo texto', tema: 'ia', temaNombre: 'IA', destino: '' }),
    ],
  }
}
