import {api, bindForm, flashMessage} from './app.js';

// Autentica no servidor; a senha nunca fica no armazenamento do navegador.
bindForm(document.querySelector('form'), async data => {
    await api('login', {nome: data.get('user'), senha: data.get('password')});
    flashMessage('Login realizado. Bem-vindo ao BioLab.');
    location.href = 'index.html';
});
