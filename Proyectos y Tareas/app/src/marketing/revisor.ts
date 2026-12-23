/**
 * Revisor de cada correo de Marketing (el mismo que la app cartero y la skill
 * correo-locodea): aplica la estructura y las reglas del método de locodea.
 * Devuelve la nota (0-100), los errores y los avisos. Un correo con errores no
 * se puede programar.
 */
export interface Revision { nota: number; errores: string[]; avisos: string[]; metricas: { palabras: number; preguntas: number; enlaces: number; frases: number; yo: number; tu: number } }

export const REGLAS = {
  primero: { palabrasIdeal: [40, 90], palabrasMax: 125 },
  seguimiento: { palabrasIdeal: [15, 60], palabrasMax: 80 },
  asunto: { palabrasMax: 6, caracteresMax: 45 },
  fraseMaxPalabras: 24,
};

const JERGA = [
  'lead', 'leads', 'pipeline', 'kpi', 'kpis', 'dashboard', 'sla', 'low-code', 'low code', 'no-code', 'sinergia', 'sinergias',
  'soluciones integrales', 'transformación digital', 'revolucionar', 'revolucionario', 'líder', 'disruptivo', 'innovador',
  'escalable', 'ecosistema', 'end-to-end', 'roi', 'stack', 'partner',
];
const SPAM = ['gratis', '100 %', '100%', 'oferta', 'urgente', 'última oportunidad', 'sin coste', 'promoción', 'descuento', 'garantizado', 'haz clic', 'pincha aquí', 'click aquí'];
const APERTURAS_FLOJAS = [
  /^(hola[^\n]*\n+)?\s*(soy|me llamo|mi nombre es)\b/i,
  /espero que (est[eé]s|te encuentres)/i,
  /^(hola[^\n]*\n+)?\s*(en|desde) locodea\./i,
  /quer[ií]a presentarme/i,
  /me pongo en contacto/i,
];
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

const palabras = (t: string): number => (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu) || []).length;

function frases(t: string): string[] {
  return t.split(/(?<=[.!?…])\s+|\n+/).map((s) => s.trim()).filter((s) => palabras(s) > 0);
}

function sinFirmaNiPie(cuerpo: string): string {
  // Lo que cuenta es el mensaje: corta en la despedida o en el pie legal.
  const corte = cuerpo.search(/\n\s*(un saludo|saludos|gracias|un abrazo)[,.]?\s*(\n|$)|\n-- ?\n|\n\s*jesús alonso\s*(\n|$)|te escribo porque|si prefieres que no/i);
  return corte > 0 ? cuerpo.slice(0, corte) : cuerpo;
}

/**
 * `paso`: 0 = la pregunta (primer contacto, sin permiso), 1 = la propuesta (ya
 * dijeron que sí), 2 y 3 = seguimientos. `conPermiso` se mantiene por
 * compatibilidad: la propuesta y los seguimientos solo salen con permiso.
 */
export function revisar({ asunto = '', cuerpo = '', paso = 1, empresa = '', conPermiso = false, pie = '' }: { asunto?: string; cuerpo?: string; paso?: number; empresa?: string; conPermiso?: boolean; pie?: string }): Revision {
  const errores: string[] = [];
  const avisos: string[] = [];
  const esPregunta = paso === 0;
  const esPrimero = paso <= 1;
  const r = esPrimero ? REGLAS.primero : REGLAS.seguimiento;
  const nucleo = sinFirmaNiPie(cuerpo);
  const texto = (asunto + '\n' + cuerpo).toLowerCase();
  const n = palabras(nucleo);
  const preguntas = (nucleo.match(/\?/g) || []).length;
  const enlaces = (cuerpo.match(/https?:\/\/\S+|www\.\S+/gi) || []).filter((u) => !/locodea\.com\/privacidad/i.test(u));
  const lasFrases = frases(nucleo);
  const largas = lasFrases.filter((f) => palabras(f) > REGLAS.fraseMaxPalabras);
  const yo = (nucleo.match(/\b(nosotros|nuestr[oa]s?|ofrecemos|somos|hacemos|nuestra empresa|locodea\.)/gi) || []).length;
  const tu = (nucleo.match(/\b(tu|tus|te|vuestr[oa]s?|os|ten[eé]is|hac[eé]is|vosotros|usted|su empresa)\b/gi) || []).length;

  // Marcadores sin rellenar
  const huecos = (asunto + cuerpo).match(/\{[a-z_]+\}/gi);
  if (huecos) errores.push(`Quedan huecos sin rellenar: ${[...new Set(huecos)].join(', ')}`);

  // Longitud
  if (n > r.palabrasMax) errores.push(`Demasiado largo: ${n} palabras (máximo ${r.palabrasMax}). Corta hasta que se lea en el móvil sin desplazar.`);
  else if (n > r.palabrasIdeal[1]) avisos.push(`${n} palabras: lo ideal es ${r.palabrasIdeal[0]}-${r.palabrasIdeal[1]}.`);
  else if (n < r.palabrasIdeal[0] && esPrimero) avisos.push(`${n} palabras: puede quedarse sin contexto (ideal ${r.palabrasIdeal[0]}-${r.palabrasIdeal[1]}).`);

  // Asunto
  if (esPrimero) {
    const pa = palabras(asunto);
    if (!asunto.trim()) errores.push('Falta el asunto.');
    if (pa > REGLAS.asunto.palabrasMax || asunto.length > REGLAS.asunto.caracteresMax) avisos.push(`Asunto largo (${pa} palabras). Mejor 2-5 palabras, como lo escribiría un compañero.`);
    if (/^\s*(re|rv|fw|fwd)\s*:/i.test(asunto)) errores.push('El primer correo no puede llevar un «RE:» o «RV:» falso.');
    if (/[A-ZÁÉÍÓÚÑ]{4,}/.test(empresa ? asunto.split(empresa).join('') : asunto)) errores.push('Asunto con palabras en mayúsculas.');
    if (/[!¡]/.test(asunto) || EMOJI.test(asunto)) errores.push('Asunto con exclamaciones o emojis.');
    if (empresa && !empresa.toLowerCase().split(/[ ,.()]+/).filter(p => p.length > 3 && !['laboratorios', 'talleres', 'grupo', 'industrias', 'transportes', 'construcciones'].includes(p)).concat(empresa.toLowerCase().split(/[ ,]/)[0]).some(p => texto.includes(p))) avisos.push(`No se menciona a ${empresa}: el correo debe notarse escrito para ellos.`);
  }

  // Preguntas y llamada a la acción
  if (preguntas === 0) avisos.push('No hay ninguna pregunta: termina con una sola pregunta fácil de contestar.');
  if (preguntas > 2) errores.push(`${preguntas} preguntas: deja una sola, la del final.`);
  else if (preguntas === 2) avisos.push('Dos preguntas: mejor una.');
  if (/\b(llamada de \d+|\d+ minutos|agenda|calendly|reservar? (una )?(reuni[oó]n|cita))\b/i.test(nucleo) && esPrimero) avisos.push('Pedir reunión o agenda en el primer correo rinde menos que preguntar por el interés («¿Te lo enseño?»).');

  // Enlaces y adjuntos
  const enlacesMax = esPregunta ? 0 : conPermiso || paso >= 1 ? 1 : 0;
  if (enlaces.length > enlacesMax) (enlaces.length > 1 || esPregunta ? errores : avisos).push(esPregunta ? 'La pregunta va sin enlaces: un enlace en el primer correo lo manda a correo no deseado. La propuesta sale cuando contestan.' : `${enlaces.length} enlace(s): cuando ya te han dado permiso, como mucho uno.`);
  if (esPregunta && /\{\{\w+\}\}/.test(asunto + cuerpo)) errores.push('La pregunta no lleva {{propuesta}} ni {{maqueta}}: los enlaces van en el correo 1.');
  if (/adjunt/i.test(nucleo) && esPregunta) avisos.push('Habla de un adjunto: en la pregunta no se adjunta nada. La propuesta en PDF sale cuando contestan que sí.');

  // Precios (regla de locodea.)
  if (/€|\beuros?\b|\bdesde (?!(1[89]|20)\d\d\b(?![.,]\d))(?!las? \d)\d|precio cerrado|a precio de/i.test(cuerpo)) errores.push('Aparece un precio o una fórmula de precio: en la prospección no se habla de importes.');
  if (/\bpapel(es|eo)?\b|sin papeles?|a limpio/i.test(asunto + cuerpo)) errores.push('Habla de papel: el mensaje de locodea. es digitalizar sus sistemas con Microsoft, con programas suyos y a su medida (references/mensaje.md).');

  // Marca
  if (/\bLocodea\b|\bLOCODEA\b|\blocodea(?!\.)\b/.test(asunto + cuerpo.replace(/locodea\.com/gi, ''))) errores.push('La marca se escribe «locodea.» (minúscula y punto).');

  // Tono
  if (/[!¡]/.test(nucleo)) errores.push('Sin exclamaciones.');
  if (EMOJI.test(cuerpo)) errores.push('Sin emojis.');
  const jerga = JERGA.filter((j) => new RegExp(`(^|[^\\p{L}])${j}([^\\p{L}]|$)`, 'iu').test(nucleo));
  if (jerga.length) avisos.push(`Jerga de consultor: ${jerga.join(', ')}. Dilo como lo diría el cliente.`);
  const spam = SPAM.filter((s) => texto.includes(s));
  if (spam.length) avisos.push(`Palabras que huelen a publicidad masiva: ${spam.join(', ')}.`);
  if (esPrimero && APERTURAS_FLOJAS.some((re) => re.test(nucleo.trim()))) avisos.push('Empieza hablando de ti. La primera frase tiene que ser sobre ellos (lo que has visto o el motivo concreto).');
  if (yo > tu + 1) avisos.push(`Habla más de locodea. (${yo}) que de ellos (${tu}).`);
  if (esPrimero && /^\s*[-•*·]\s+/m.test(nucleo)) avisos.push('Lista de servicios: en el primer correo se habla de UNA cosa, no del catálogo.');
  if (/—/.test(nucleo)) avisos.push('Guiones largos (—): delatan texto de IA. Usa comas o puntos.');
  if (esPrimero && /\b(inteligencia artificial|IA|Power Platform|Dataverse|Copilot Studio)\b/.test(nucleo)) avisos.push('Nombra la tecnología en el primer correo: habla del proceso del cliente (Gong: vender el producto baja la respuesta).');
  if (esPrimero && /^(hola[^\n]*\n+)?\s*(yo|nosotros)\b/i.test(nucleo.trim())) avisos.push('No empieces por «yo» o «nosotros».');
  if (largas.length) avisos.push(`${largas.length} frase(s) de más de ${REGLAS.fraseMaxPalabras} palabras.`);

  // Pie legal / baja
  if (!/baja|no te vuelva a escribir|no volver a escribirte|darte de baja/i.test(cuerpo + pie)) errores.push('Falta la forma sencilla de darse de baja.');

  const nota = Math.max(0, Math.min(100, 100 - errores.length * 25 - avisos.length * 7));
  return {
    nota,
    errores,
    avisos,
    metricas: { palabras: n, preguntas, enlaces: enlaces.length, frases: lasFrases.length, yo, tu },
  };
}
