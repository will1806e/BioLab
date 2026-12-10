const transferPrefix = 'biolab-csv-';

export function enableCsvImport() {
    const form = document.getElementById('formcsv');
    const input = form.elements.arquivo;
    const button = document.getElementById('botao-csv');
    const status = document.getElementById('csv-status');
    input.addEventListener('change', () => {
        button.disabled = !input.files.length;
        status.textContent = '';
    });
    form.addEventListener('submit', event => {
        event.preventDefault();
        const file = input.files[0];
        if (!file || button.disabled) return;
        if (file.size >= 2 * 1024 * 1024) {
            status.textContent = 'Selecione um CSV com menos de 2 MB.';
            return;
        }
        button.disabled = true;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const token = crypto.randomUUID();
                sessionStorage.setItem(transferPrefix + token, reader.result);
                location.assign('index.html#csv=' + token);
            } catch {
                status.textContent = 'O navegador não conseguiu transferir o CSV para o dashboard.';
                button.disabled = false;
            }
        };
        reader.onerror = () => {
            status.textContent = 'Não foi possível ler o arquivo.';
            button.disabled = false;
        };
        reader.readAsDataURL(file);
    });
}

export function takeCsv() {
    const token = new URLSearchParams(location.hash.slice(1)).get('csv');
    if (!token) return null;
    const key = transferPrefix + token;
    const encoded = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    history.replaceState(null, '', location.pathname + location.search);
    if (!encoded) return null;
    const bytes = Uint8Array.from(atob(encoded.slice(encoded.indexOf(',') + 1)), c => c.charCodeAt(0));
    const data = new FormData();
    data.append('arquivo', new Blob([bytes]), 'corridas.csv');
    return data;
}
