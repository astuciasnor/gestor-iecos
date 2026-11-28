// Agenda do Docente (agenda_docente_turma.html): as sub-abas Dia a dia do Docente,
// Dia a dia da Turma e Buscar Componente, a barra lateral (Ano, Anual/PLs,
// Unidade, Faculdade/Curso, Turmas) e o link que guarda a tela.
// Saiu de js/agenda_publica.js em 28/11/2026 (arrumacao, sem mudar a tela): la
// fica a agenda dos alunos e o que e comum (publicacoes, Dia a dia do Docente).
// agenda_publica.js chama iniciarAgendaDocente() com o estado e as funcoes dela
// que este arquivo usa (ctx); o resto e o mesmo codigo de antes.
import { UNIDADE_PADRAO } from './unidades.mjs?v=202611281906';
import { escapeHtml } from './texto.mjs?v=202611281906';
import { store } from './store.js?v=202611281906';
import { fmtCH } from './quadro_dias.mjs?v=202611281906';
import { getCursoSiglaDaTurma, getTurmaBaseLabel } from './curso_turma_helpers.js?v=202611281906';
import { chaveComponente, nomesDasComponentes } from './indicadores.mjs?v=202611281906';
import { aulasDaTurma, cursosDaUnidade, detalheDaLinha, linhasDaComponente, linhasDaTurma, nomeDoCurso, nomeUnidade, planoDaUnidade, quadroTurmaDoPlano, tabelaDaComponenteHtml, turmasDosPlanos, unidadeDe } from './quadro_turma.mjs?v=202611281906';

// ===== Ligacao com agenda_publica.js =====
// ctx: { state, els, modoDocente, antesDeDesenhar, definirQuadros, quadros, pubDaKey,
//        renderActiveView, selecionarDocente, publicacoesDoDocente, comPlanoDaPublicacao,
//        getDisplayPublications, publicationYear, pickActivePublication, normalizeText, escapeHtmlAttr }
let ctx = null;
let state = null;
let els = null;

export function iniciarAgendaDocente(contexto) {
    ctx = contexto;
    state = contexto.state;
    els = contexto.els;
}

const renderActiveView = () => ctx.renderActiveView();
const selecionarDocente = (...args) => ctx.selecionarDocente(...args);
const publicacoesDoDocente = () => ctx.publicacoesDoDocente();
const comPlanoDaPublicacao = (pub, conta) => ctx.comPlanoDaPublicacao(pub, conta);
const getDisplayPublications = (...args) => ctx.getDisplayPublications(...args);
const publicationYear = (pub) => ctx.publicationYear(pub);
const pickActivePublication = (...args) => ctx.pickActivePublication(...args);
const normalizeText = (valor) => ctx.normalizeText(valor);
const escapeHtmlAttr = (valor) => ctx.escapeHtmlAttr(valor);

// ===== Ano, PLs e sub-abas =====

// Agenda do Docente: so o Ano (todos os PLs publicados dele aparecem, um quadro
// por PL). Padrao: ?ano= do link, senao o ano do PL em curso (ou o proximo).
export function setupAnoDocente() {
    const sel = document.getElementById('doc-sel-ano');
    const pubs = state.publicPublications?.length
        ? getDisplayPublications(state.publicPublications, state.activePublicationKey)
        : [{ termStart: store.settings.termStart }];
    const anos = [...new Set(pubs.map(publicationYear).filter(Boolean))].sort();
    const pedido = String(new URLSearchParams(window.location.search || '').get('ano') || '').trim();
    const emCurso = publicationYear(pickActivePublication(pubs.filter((pub) => pub.termEnd)) || pubs[0]);
    state.anoDocente = anos.includes(pedido) ? pedido : (anos.includes(emCurso) ? emCurso : (anos[0] || ''));
    const params = new URLSearchParams(window.location.search || '');
    // periodo=anual: o professor escolheu Anual (o link guarda; sem periodo = PL do momento).
    state.plDocente = String(params.get('periodo') || '').trim().toUpperCase();
    const pediuAnual = state.plDocente === 'ANUAL';
    if (pediuAnual) state.plDocente = '';
    // Sem PL no link: abre no PL do momento (em curso; senao o proximo) do ano
    // escolhido, nas duas sub-abas (pedido de 28/11/2026; antes abria em Anual).
    if (!state.plDocente && !pediuAnual) {
        const doMomento = pickActivePublication(pubs.filter((pub) => pub.termEnd && publicationYear(pub) === state.anoDocente));
        state.plDocente = String(doMomento?.periodo || '').trim().toUpperCase();
    }
    state.plPorSubaba = { docente: state.plDocente, turma: state.plDocente, componente: state.plDocente };
    const vista = String(params.get('vista') || '');
    if (vista === 'turma' || vista === 'componente') state.subabaDocente = vista;
    state.compDoc = String(params.get('componente') || '').trim();
    // ?turma=EP2027: a turma do Dia a dia da Turma (com a unidade e o curso dela).
    const turmaId = String(params.get('turma') || '').trim();
    if (turmaId) {
        const curso = getCursoSiglaDaTurma(turmaId);
        state.turmaDoc = { unidade: unidadeDe(curso), curso, turmaId, destaque: '' };
    }
    renderBotoesPLDocente();
    ligarSubabasDocente();
    ligarLateralTurma();
    ligarBuscaComponente();
    if (sel) {
        sel.innerHTML = anos.map((ano) => `<option value="${ano}"${ano === state.anoDocente ? ' selected' : ''}>${ano}</option>`).join('');
        sel.disabled = anos.length < 2;
        sel.addEventListener('change', () => {
            state.anoDocente = sel.value;
            // Outro ano: as duas sub-abas voltam para Anual.
            state.plDocente = '';
            state.plPorSubaba = { docente: '', turma: '', componente: '' };
            state.turmaDoc.destaque = '';
            renderBotoesPLDocente();
            atualizarLinkDocente();
            renderActiveView();
        });
    }
    // Aberta pelo link na Turma ou na Busca (sem nome de docente): desenha ja.
    if (state.subabaDocente !== 'docente') {
        syncSubabasDocente();
        renderActiveView();
    }
}

// Agenda do Docente, barra lateral: Anual | PL1 | PL2 ... (os PLs do ano escolhido,
// publicados ou so cadastrados). Comeca em Anual (pedido de 24/11/2026; o nome
// "Ano inteiro" virou "Anual" em 28/11/2026).
function periodosDoAnoDocente() {
    const { publications, naoPublicados } = publicacoesDoDocente();
    return [...publications, ...naoPublicados]
        .sort((a, b) => String(a.termStart).localeCompare(String(b.termStart)))
        .map((pub) => String(pub.periodo || '').trim().toUpperCase())
        .filter((periodo, i, lista) => periodo && lista.indexOf(periodo) === i);
}

function renderBotoesPLDocente() {
    const nav = document.getElementById('doc-pls');
    if (!nav) return;
    const periodos = periodosDoAnoDocente();
    if (state.plDocente && !periodos.includes(state.plDocente)) state.plDocente = '';
    const botao = (valor, texto) => `<button type="button" class="pub-pill doc-pl-btn${state.plDocente === valor ? ' active' : ''}" data-doc-pl="${escapeHtmlAttr(valor)}" aria-pressed="${state.plDocente === valor}">${texto}</button>`;
    nav.innerHTML = botao('', '&#128197; Anual') + periodos.map((periodo) => botao(periodo, escapeHtml(periodo))).join('');
    if (nav.dataset.ligado) return;
    nav.dataset.ligado = '1';
    nav.addEventListener('click', (event) => {
        const alvo = event.target.closest('[data-doc-pl]');
        if (!alvo || alvo.dataset.docPl === state.plDocente) return;
        state.plDocente = alvo.dataset.docPl;
        renderBotoesPLDocente();
        atualizarLinkDocente();
        renderActiveView();
    });
}

// Agenda do Docente: Dia a dia do Docente | Dia a dia da Turma (cada uma na sua tela).
function ligarSubabasDocente() {
    const nav = document.querySelector('.doc-subabas');
    if (!nav) return;
    syncSubabasDocente();
    nav.addEventListener('click', (event) => {
        const alvo = event.target.closest('[data-doc-subaba]');
        if (!alvo || alvo.dataset.docSubaba === state.subabaDocente) return;
        mudarSubabaDocente(alvo.dataset.docSubaba);
        atualizarLinkDocente();
        renderActiveView();
        window.scrollTo({ top: 0 });
    });
}

// Troca a sub-aba aberta: guarda o PL da que sai e volta o PL da que entra.
export function mudarSubabaDocente(nova) {
    const destino = ['turma', 'componente'].includes(nova) ? nova : 'docente';
    if (destino === state.subabaDocente) return;
    state.plPorSubaba[state.subabaDocente] = state.plDocente;
    state.subabaDocente = destino;
    state.plDocente = state.plPorSubaba[destino] || '';
    syncSubabasDocente();
    renderBotoesPLDocente();
}

function syncSubabasDocente() {
    document.querySelectorAll('.doc-subabas [data-doc-subaba]').forEach((btn) => {
        const ativa = btn.dataset.docSubaba === state.subabaDocente;
        btn.classList.toggle('active', ativa);
        btn.setAttribute('aria-selected', ativa ? 'true' : 'false');
    });
    // Barra lateral: Unidade na Turma e na Busca; Faculdade/Curso e turmas so na Turma.
    const lateral = document.getElementById('doc-lat-turma');
    if (lateral) lateral.hidden = state.subabaDocente === 'docente';
    const soTurma = document.getElementById('doc-lat-so-turma');
    if (soTurma) soTurma.hidden = state.subabaDocente !== 'turma';
    const busca = document.getElementById('doc-busca-comp');
    if (busca) busca.hidden = state.subabaDocente !== 'componente';
}

// ===== Dia a dia da Turma (28/11/2026) =====
// O mesmo quadro de Indicadores > Dia a dia da turma (js/quadro_turma.mjs), com
// o que esta publicado e so para consulta: uma linha por componente, o(s)
// docente(s) e os dias. Unidade, Faculdade/Curso e Turma na barra lateral.

// Roda fn com o PL no store (como o withPlanContext do app).
const comPlanoDoPL = (meta, allocations, fn) => comPlanoDaPublicacao({ ...meta, allocations }, fn);

// Planos publicados do ano (ou so do PL escolhido), na unidade escolhida, com as ofertas.
function planosDaTurmaDocente() {
    const { publications } = publicacoesDoDocente();
    return publications
        .filter((pub) => !state.plDocente || String(pub.periodo || '').trim().toUpperCase() === state.plDocente)
        .sort((a, b) => String(a.termStart).localeCompare(String(b.termStart)))
        .map((pub) => planoDaUnidade(
            { key: pub.key, periodo: pub.periodo, termStart: pub.termStart, termEnd: pub.termEnd },
            pub.allocations, state.turmaDoc.unidade));
}

function ligarLateralTurma() {
    const selUnidade = document.getElementById('doc-sel-unidade');
    const selCurso = document.getElementById('doc-sel-curso');
    const box = document.getElementById('doc-turmas');
    if (selUnidade) {
        const unidades = [...new Set((store.rawData?.cursos || []).map((c) => unidadeDe(c.sigla)))];
        if (!unidades.includes(UNIDADE_PADRAO)) unidades.unshift(UNIDADE_PADRAO);
        selUnidade.innerHTML = unidades.map((u) => `<option value="${escapeHtmlAttr(u)}">${escapeHtml(u === nomeUnidade(u) ? u : `${nomeUnidade(u)} (${u})`)}</option>`).join('');
        selUnidade.addEventListener('change', () => {
            state.turmaDoc = { unidade: selUnidade.value, curso: '', turmaId: '', destaque: '' };
            atualizarLinkDocente();
            renderActiveView();
        });
    }
    selCurso?.addEventListener('change', () => {
        state.turmaDoc.curso = selCurso.value;
        atualizarLinkDocente();
        renderActiveView();
    });
    box?.addEventListener('click', (event) => {
        const btn = event.target.closest('button[data-doc-turma]');
        if (!btn || btn.dataset.docTurma === state.turmaDoc.turmaId) return;
        state.turmaDoc.turmaId = btn.dataset.docTurma;
        state.turmaDoc.destaque = '';
        atualizarLinkDocente();
        renderActiveView();
    });
}

// Barra lateral da Turma: os selects seguem o estado; as turmas, os planos.
function renderLateralTurma(planos) {
    const t = state.turmaDoc;
    const selUnidade = document.getElementById('doc-sel-unidade');
    if (selUnidade) selUnidade.value = t.unidade;
    const selCurso = document.getElementById('doc-sel-curso');
    if (selCurso) {
        const cursos = cursosDaUnidade(t.unidade);
        if (t.curso && !cursos.some((c) => c.sigla === t.curso)) t.curso = '';
        selCurso.innerHTML = `<option value="">Todos</option>${cursos.map((c) => `<option value="${escapeHtmlAttr(c.sigla)}" title="${escapeHtmlAttr(c.curso)}">${escapeHtml(`${c.sigla} - ${c.curso}`)}</option>`).join('')}`;
        selCurso.value = t.curso;
    }
    const box = document.getElementById('doc-turmas');
    if (!box) return;
    const turmas = turmasDosPlanos(planos, t.curso);
    box.innerHTML = turmas.length
        ? turmas.map((x) => `<button type="button" class="doc-turma-chip${x.id === t.turmaId ? ' active' : ''}" data-doc-turma="${escapeHtmlAttr(x.id)}" aria-pressed="${x.id === t.turmaId}"
            title="${escapeHtmlAttr([x.rotulo, nomeDoCurso(x.curso), x.turno, x.campus].filter(Boolean).join(' · '))}">${escapeHtml(x.rotulo)}</button>`).join('')
        : '<span class="doc-turmas-vazio">Nenhuma turma com aulas publicadas neste período.</span>';
}

// Nome do docente no quadro da turma: um link que abre o Dia a dia dele (o
// clique no nome da componente continua destacando a linha). O docente
// escolhido fica em negrito.
function nomeDocenteNaTurma(d) {
    const eu = state.docente.nome && normalizeText(d.nome) === normalizeText(state.docente.nome);
    return `<button type="button" class="dd-rot-docente doc-link-docente${eu ? ' doc-eu' : ''}" data-ver-docente="${escapeHtmlAttr(d.nome)}" title="${escapeHtmlAttr(`Ver o Dia a dia de ${d.nome}`)}">${escapeHtml(d.nome)}</button>`;
}

// Dia a dia da Turma: clicar no nome de um docente abre o Dia a dia do Docente
// dele, no PL do quadro em que o nome estava.
function abrirDocenteDaTurma(nome, planKey) {
    const alvo = normalizeText(nome);
    if (!alvo) return;
    const pub = publicacoesDoDocente().publications.find((p) => p.key === planKey);
    if (pub) state.plPorSubaba.docente = String(pub.periodo || '').trim().toUpperCase();
    const publicado = (state.docentesDisponiveis || []).find((d) => normalizeText(d) === alvo);
    selecionarDocente(publicado || nome);
    window.scrollTo({ top: 0 });
}

export function renderTurmaDocente() {
    ctx.antesDeDesenhar();
    if (!els.resultadoAgenda) return;
    els.resultadoAgenda.hidden = false;
    const planos = planosDaTurmaDocente();
    renderLateralTurma(planos);
    const quadrosDiasPub = [];
    ctx.definirQuadros(quadrosDiasPub);
    const t = state.turmaDoc;
    const periodo = state.plDocente ? `${state.anoDocente} - ${state.plDocente}` : `Ano de ${state.anoDocente}`;
    if (!t.turmaId) {
        els.resultadoAgenda.innerHTML = `<div class="doc-boas-vindas">Escolha uma <b>turma</b> na barra lateral, à esquerda
            (Unidade e Faculdade/Curso ajudam a achar). Ou, no <b>Dia a dia do Docente</b>, clique numa componente:
            abre aqui a turma dela, no PL dela, com a componente em destaque.
            <br>Aparecem todas as componentes da turma, quem dá cada uma e em que dias. Mostra o que a coordenação já publicou.</div>`;
        return;
    }

    const turmaId = t.turmaId;
    const [plDestaque, ...resto] = t.destaque.split('|');
    let chTotal = 0;
    let nComp = 0;
    const blocos = planos.filter((p) => p.ofertas.some((o) => o.turmaId === turmaId)).map((plano) => {
        const aulas = aulasDaTurma(plano, turmaId, comPlanoDoPL);
        const linhas = linhasDaTurma(plano, turmaId, aulas);
        nComp += linhas.length;
        chTotal += linhas.reduce((n, l) => n + (Number(l.oferta.ch) || 0), 0);
        const porKey = new Map();
        linhas.forEach((l) => l.keys.forEach((k) => porKey.set(k, l)));
        const { html, quadro } = quadroTurmaDoPlano({
            plano, turmaId, aulas,
            ano: state.anoDocente,
            destaque: plDestaque === plano.meta.key ? resto.join('|') : '',
            indice: quadrosDiasPub.length,
            classe: 'dd-quadro--turma',
            detalhe: (comp) => (porKey.has(comp.key) ? detalheDaLinha(porKey.get(comp.key), nomeDocenteNaTurma) : null)
        });
        if (quadro) quadrosDiasPub.push(quadro);
        return `<div class="doc-turma-pl" data-plan-key="${escapeHtmlAttr(plano.meta.key)}">${html}</div>`;
    }).join('');

    const sigla = getCursoSiglaDaTurma(turmaId);
    const linha = [
        escapeHtml(periodo),
        nComp ? `${nComp} componente${nComp === 1 ? '' : 's'} · ${fmtCH(chTotal) || 0} h` : '',
        nComp ? '<span class="pub-dias-dica">Clique no nome de uma componente para destacá-la. Passe o mouse num dia para ver as aulas.</span>' : ''
    ].filter(Boolean).join(' &nbsp;|&nbsp; ');
    els.resultadoAgenda.innerHTML = `
        <div class="pub-result-context">
            <h2 class="pub-result-title">${escapeHtml(getTurmaBaseLabel(turmaId))}</h2>
            ${sigla ? `<span class="pub-result-badge">${escapeHtml(nomeDoCurso(sigla))}</span>` : ''}
            <p class="pub-dias-linha">${linha}</p>
        </div>
        ${blocos ? `<div class="pub-dias">${blocos}</div>` : `<div class="pub-empty-state">Sem aulas publicadas desta turma em ${escapeHtml(periodo)}.</div>`}`;
    els.resultadoAgenda.querySelector('.dd-rot-destaque')?.scrollIntoView({ block: 'center' });
}

// ===== Buscar Componente (28/11/2026) =====
// O professor digita a componente e ve quem da, em qual turma e PL (o que esta
// publicado). A mesma busca de Indicadores > Busca componente (js/quadro_turma.mjs),
// so para consulta: a linha abre a turma; o nome do docente, o Dia a dia dele.
let linhasCompDoc = [];

function ligarBuscaComponente() {
    const inp = document.getElementById('doc-inp-componente');
    if (!inp) return;
    // X para apagar (como no campo Professor): aparece quando ha texto.
    const limpar = document.getElementById('btn-limpar-componente');
    const syncLimpar = () => { if (limpar) limpar.style.display = inp.value ? 'flex' : 'none'; };
    inp.value = state.compDoc;
    syncLimpar();
    limpar?.addEventListener('click', () => {
        inp.value = '';
        syncLimpar();
        inp.focus();
        if (!state.compDoc) return;
        state.compDoc = '';
        atualizarLinkDocente();
        renderActiveView();
    });
    inp.addEventListener('change', () => {
        state.compDoc = inp.value.trim();
        atualizarLinkDocente();
        renderActiveView();
    });
    inp.addEventListener('input', () => {
        syncLimpar();
        if (inp.value.trim() || !state.compDoc) return;
        state.compDoc = ''; // apagou: volta para "Digite o nome"
        atualizarLinkDocente();
        renderActiveView();
    });
}

export function renderComponenteDocente() {
    ctx.antesDeDesenhar();
    if (!els.resultadoAgenda) return;
    els.resultadoAgenda.hidden = false;
    const planos = planosDaTurmaDocente();
    renderLateralTurma(planos);
    ctx.definirQuadros([]);
    linhasCompDoc = [];
    const periodo = state.plDocente ? `${state.anoDocente} - ${state.plDocente}` : `Ano de ${state.anoDocente}`;
    const nomes = nomesDasComponentes(planos.flatMap((p) => p.ofertas));
    const lista = document.getElementById('doc-lista-componentes');
    if (lista) lista.innerHTML = nomes.map((n) => `<option value="${escapeHtmlAttr(n)}"></option>`).join('');
    const inp = document.getElementById('doc-inp-componente');
    if (inp && document.activeElement !== inp) {
        inp.value = state.compDoc;
        const limpar = document.getElementById('btn-limpar-componente');
        if (limpar) limpar.style.display = inp.value ? 'flex' : 'none';
    }

    if (!state.compDoc) {
        els.resultadoAgenda.innerHTML = `<div class="doc-boas-vindas">Digite o nome da <b>componente</b> no campo acima e escolha na lista
            (${nomes.length} componente${nomes.length === 1 ? '' : 's'} com aula em ${escapeHtml(periodo)}, na unidade escolhida à esquerda).
            Aparece <b>quem dá</b>, em <b>qual turma</b> e em <b>qual PL</b>, com a CH, as datas e o horário.
            Clique numa linha para ver a turma; no nome do docente, o Dia a dia dele.</div>`;
        return;
    }
    const chave = chaveComponente(state.compDoc);
    const nome = nomes.find((n) => chaveComponente(n) === chave) || state.compDoc;
    const linhas = linhasDaComponente(chave, planos, comPlanoDoPL);
    linhasCompDoc = linhas;
    if (!linhas.length) {
        els.resultadoAgenda.innerHTML = `<div class="pub-empty-state">Nenhuma oferta publicada de “${escapeHtml(state.compDoc)}” em ${escapeHtml(periodo)}. Escolha um nome da lista.</div>`;
        return;
    }
    const turmas = new Set(linhas.map((l) => l.oferta.turmaId));
    const docentes = new Set(linhas.flatMap((l) => l.oferta.docentes.map((d) => d.nome)));
    const resumo = [
        escapeHtml(periodo),
        `${linhas.length} oferta${linhas.length === 1 ? '' : 's'} · ${turmas.size} turma${turmas.size === 1 ? '' : 's'} · ${docentes.size} docente${docentes.size === 1 ? '' : 's'}`,
        '<span class="pub-dias-dica">Clique numa linha para ver a turma; no nome do docente, o Dia a dia dele.</span>'
    ].join(' &nbsp;|&nbsp; ');
    // Tabela comum com os Indicadores (quadro_turma.mjs); aqui so consulta: a linha
    // abre a turma e o nome do docente, o Dia a dia dele.
    els.resultadoAgenda.innerHTML = `
        <div class="pub-result-context">
            <h2 class="pub-result-title">${escapeHtml(nome)}</h2>
            <p class="pub-dias-linha">${resumo}</p>
        </div>
        ${tabelaDaComponenteHtml(linhas, {
            linha: (l, i) => ({ atributos: `data-comp-doc="${i}" data-plan-key="${escapeHtmlAttr(l.meta.key)}" title="${escapeHtmlAttr(`Ver a turma ${l.turma} no ${l.meta.periodo}`)}"` }),
            turmaHtml: (l, i) => `<button type="button" class="doc-link-turma" data-comp-doc-turma="${i}">${escapeHtml(l.turma)}</button>`,
            nomeHtml: nomeDocenteNaTurma,
            classe: 'doc-comp-tabela'
        })}`;
}

// Uma linha da busca: abre a turma no PL dela, com a componente em destaque.
function abrirTurmaDaLinhaComp(i) {
    const l = linhasCompDoc[i];
    if (!l) return;
    const plano = planosDaTurmaDocente().find((p) => p.meta.key === l.meta.key);
    const key = plano
        ? aulasDaTurma(plano, l.oferta.turmaId, comPlanoDoPL).porOferta.get(`${chaveComponente(l.oferta.disciplina)}|${l.oferta.subturma}`)?.key || ''
        : '';
    const curso = getCursoSiglaDaTurma(l.oferta.turmaId);
    state.turmaDoc = { unidade: unidadeDe(curso), curso, turmaId: l.oferta.turmaId, destaque: key ? `${l.meta.key}|${key}` : '' };
    state.plPorSubaba.turma = String(l.meta.periodo || '').trim().toUpperCase();
    mudarSubabaDocente('turma');
    atualizarLinkDocente();
    renderActiveView();
    window.scrollTo({ top: 0 });
}

// Dia a dia do Docente: clicar numa componente abre a turma dela no Dia a dia
// da Turma, no PL dela, com a componente em destaque (e a unidade e o curso dela).
function abrirTurmaDaComponente(key, pubKey) {
    const turmaId = String(key || '').split('|')[0];
    if (!turmaId) return;
    const pub = publicacoesDoDocente().publications.find((p) => p.key === pubKey);
    const curso = getCursoSiglaDaTurma(turmaId);
    state.turmaDoc = { unidade: unidadeDe(curso), curso, turmaId, destaque: pub ? `${pub.key}|${key}` : '' };
    if (pub) state.plPorSubaba.turma = String(pub.periodo || '').trim().toUpperCase();
    mudarSubabaDocente('turma');
    atualizarLinkDocente();
    renderActiveView();
}

// Agenda do Docente: o endereco leva o nome e o ano (o professor pode guardar o link).
export function atualizarLinkDocente() {
    if (!ctx?.modoDocente) return;
    try {
        const url = new URL(window.location.href);
        if (state.docente.nome) url.searchParams.set('docente', state.docente.nome);
        else url.searchParams.delete('docente');
        if (state.anoDocente) url.searchParams.set('ano', state.anoDocente);
        url.searchParams.set('periodo', state.plDocente || 'anual');
        if (state.subabaDocente !== 'docente') url.searchParams.set('vista', state.subabaDocente);
        else url.searchParams.delete('vista');
        if (state.subabaDocente === 'componente' && state.compDoc) url.searchParams.set('componente', state.compDoc);
        else url.searchParams.delete('componente');
        if (state.subabaDocente === 'turma' && state.turmaDoc.turmaId) url.searchParams.set('turma', state.turmaDoc.turmaId);
        else url.searchParams.delete('turma');
        window.history.replaceState({}, '', url);
    } catch (_) {
        // ignora ambientes sem history API
    }
}

// Clique no resultado: nome do docente (Dia a dia dele), linha da busca (turma),
// componente do quadro (no Dia a dia do Docente abre a turma; na Turma, destaca).
export function cliqueNoResultadoDocente(event) {
    const verDocente = event.target.closest('button[data-ver-docente]');
    if (verDocente) {
        abrirDocenteDaTurma(verDocente.dataset.verDocente, verDocente.closest('[data-plan-key]')?.dataset.planKey || '');
        return;
    }
    const linhaComp = event.target.closest('[data-comp-doc-turma], tr[data-comp-doc]');
    if (linhaComp) {
        abrirTurmaDaLinhaComp(Number(linhaComp.dataset.compDocTurma ?? linhaComp.dataset.compDoc));
        return;
    }
    const rot = event.target.closest('.dd-rot[data-dd-comp]');
    if (!rot || event.target.closest('button, a')) return;
    if (state.subabaDocente === 'docente') {
        const key = rot.dataset.ddComp;
        const quadro = ctx.quadros()[Number(rot.closest('[data-dd-quadro]')?.dataset.ddQuadro)];
        abrirTurmaDaComponente(key, ctx.pubDaKey().get(key) || quadro?.plano || '');
        return;
    }
    const bloco = rot.closest('[data-plan-key]');
    if (!bloco) return;
    const chave = `${bloco.dataset.planKey}|${rot.dataset.ddComp}`;
    state.turmaDoc.destaque = state.turmaDoc.destaque === chave ? '' : chave;
    const rolagem = window.scrollY;
    renderTurmaDocente();
    window.scrollTo({ top: rolagem });
}
