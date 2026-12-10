// Utilitários compartilhados. Cada HTML importa seu próprio módulo de página.
const pendingLoads = new Map();
let nextLoadId = 0;
let navigationPending = false;
let loadingTimer;
const loadingScreen = document.createElement('div');
loadingScreen.id = 'app-loading';
loadingScreen.className = 'app-loading';
loadingScreen.hidden = true;
loadingScreen.setAttribute('role', 'status');
loadingScreen.setAttribute('aria-live', 'polite');
loadingScreen.setAttribute('aria-atomic', 'true');
loadingScreen.innerHTML = '<div class="app-loading__card"><span class="app-loading__spinner" aria-hidden="true"></span><strong>BioLab</strong><span class="app-loading__label">Carregando…</span></div>';
document.body.append(loadingScreen);

function refreshLoading() {
    clearTimeout(loadingTimer);
    const active = [...pendingLoads.values()];
    const label = active.find(item => item.mutation)?.label || active.at(-1)?.label || 'Abrindo página…';
    loadingScreen.querySelector('.app-loading__label').textContent = label;
    if (!active.length && !navigationPending) {
        loadingScreen.hidden = true;
        document.body.removeAttribute('aria-busy');
        return;
    }
    document.body.setAttribute('aria-busy', 'true');
    loadingTimer = setTimeout(() => { loadingScreen.hidden = false; }, 140);
}

function loadingLabel(path, mutation) {
    if (mutation) {
        if (path.includes('equipamentos')) return 'Cadastrando equipamento…';
        if (path.includes('lotes')) return 'Salvando lote…';
        if (path.includes('analitos')) return 'Salvando analito…';
        if (path.includes('corridas/importar')) return 'Importando arquivo CSV…';
        if (path.includes('corridas')) return 'Registrando corrida…';
        if (path.includes('login')) return 'Entrando na conta…';
        if (path.includes('cadastro')) return 'Criando cadastro…';
        return 'Salvando informações…';
    }
    if (path.includes('sessao')) return 'Verificando acesso…';
    if (path.includes('series')) return 'Carregando gráfico…';
    if (path.includes('equipamentos')) return 'Carregando equipamentos…';
    if (path.includes('lotes')) return 'Carregando lotes…';
    if (path.includes('corridas')) return 'Carregando corridas…';
    return 'Carregando dados…';
}

document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute('download')) return;
    const destination = new URL(link.href, location.href);
    if (destination.origin !== location.origin || destination.pathname === location.pathname) return;
    navigationPending = true;
    refreshLoading();
});

export async function api(path, data) {
    const id = ++nextLoadId;
    const mutation = data !== undefined;
    pendingLoads.set(id, {mutation, label: loadingLabel(path, mutation)});
    refreshLoading();
    try {
        const response = await fetch(`/api/${path}`, {
            credentials: 'same-origin',
            ...(data === undefined ? {} : {
                method: 'POST', ...(data instanceof FormData ? {body: data} :
                    {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)})
            })
        });
        const mediaType = (response.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
        if (mediaType !== 'application/json' && !mediaType.endsWith('+json')) {
            throw new Error(`A API não retornou JSON (HTTP ${response.status}). Verifique se o servidor da aplicação está em execução.`);
        }
        const payload = await response.json();
        if (!response.ok) {
            if (response.status === 401 && !['login', 'sessao'].includes(path)) location.href = 'login.html';
            throw new Error(payload.error || 'Não foi possível concluir a operação.');
        }
        return payload;
    } finally {
        pendingLoads.delete(id);
        refreshLoading();
    }
}

// textContent impede que nomes cadastrados sejam interpretados como HTML.
export function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}

let noticeTimer;
export function message(text, kind = 'info') {
    let node = document.getElementById('mensagem');
    if (!node) {
        node = element('div'); node.id = 'mensagem';
        document.body.append(node);
    }
    clearTimeout(noticeTimer);
    node.className = `app-notice app-notice--${kind}`;
    node.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    node.replaceChildren();
    const icon = element('span', kind === 'success' ? '✓' : kind === 'error' ? '!' : 'i', 'app-notice__icon');
    icon.setAttribute('aria-hidden', 'true');
    const label = element('span', text);
    const close = element('button', '×', 'app-notice__close');
    close.type = 'button'; close.setAttribute('aria-label', 'Fechar aviso');
    close.addEventListener('click', () => { node.hidden = true; });
    node.append(icon, label, close);
    node.hidden = false;
    noticeTimer = setTimeout(() => { node.hidden = true; }, 5000);
}

export function flashMessage(text, kind = 'success') {
    sessionStorage.setItem('biolab-aviso', JSON.stringify({text, kind}));
}

const pendingNotice = sessionStorage.getItem('biolab-aviso');
if (pendingNotice) {
    sessionStorage.removeItem('biolab-aviso');
    try {
        const {text, kind} = JSON.parse(pendingNotice);
        message(text, kind);
    } catch { /* Ignora aviso antigo inválido. */ }
}

export async function sessionRequired() {
    try {
        const user = await api('sessao');
        const header = document.querySelector('body > header > div:nth-child(2)');
        if (header) {
            const exit = header.querySelector('img');
            const button = element('button', 'Sair', 'sair-conta'); button.type = 'button';
            button.addEventListener('click', async () => {
                try {
                    await api('logout', {});
                    flashMessage('Você saiu da sua conta.');
                    location.href = 'login.html';
                }
                catch (error) { message(error.message, 'error'); }
            });
            header.replaceChildren(document.createTextNode(`${user.cargo} | ${user.nome} `), button);
            if (exit) { button.replaceChildren(exit); button.setAttribute('aria-label', 'Sair da conta'); }
        }
        return user;
    } catch (error) {
        message(error.message, 'error');
        if (error.message.includes('Entre na sua conta')) location.href = 'login.html';
        throw error;
    }
}

export const formatNumber = value => new Intl.NumberFormat('pt-BR', {maximumFractionDigits: 6}).format(value);
export const formatDate = value => new Date(value).toLocaleString('pt-BR', {timeZone: 'America/Sao_Paulo'});
export const formatRule = rule => rule.replace('_', ':');

export function statusBadge(run) {
    const css = run.status === 'Aceito' ? 'success' : run.status === 'Rejeitado' ? 'danger' : 'alert';
    const badge = element('span', run.status, `status status--${css}`);
    badge.title = run.regras.map(formatRule).join(', ') || 'Nenhuma regra violada';
    return badge;
}

export function renderRuns(target, runs, history = false) {
    target.replaceChildren();
    for (const run of runs) {
        const row = element('tr');
        const values = [formatDate(run.criado_em), run.equipamento, history ? run.analito : `${run.analito} · ${run.lote}`];
        if (history) values.push(run.lote);
        values.push(`${formatNumber(run.resultado)} ${run.unidade}`);
        if (history) values.push(run.responsavel, run.cargo);
        values.forEach(value => row.append(element('td', value)));
        const status = element('td'); status.append(statusBadge(run));
        if (run.regras.length) status.append(element('small', run.regras.map(formatRule).join(' · '), 'regras-corrida'));
        row.append(status); target.append(row);
    }
    if (!runs.length) {
        const row = element('tr'), cell = element('td', 'Nenhuma corrida registrada.');
        cell.colSpan = history ? 8 : 5; row.append(cell); target.append(row);
    }
}

// Centraliza o bloqueio de envio e os erros, evitando duplo clique durante a gravação.
export function bindForm(form, handler) {
    let busy = false;
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (busy) return;
        busy = true;
        const button = form.querySelector('[type="submit"]'); button.disabled = true;
        try { await handler(new FormData(form)); }
        catch (error) { message(error.message, 'error'); }
        finally { busy = false; button.disabled = false; }
    });
}
