import {api, bindForm, flashMessage} from './app.js';

// Cadastra o usuário e orienta o próximo passo sem simular autenticação.
document.getElementById('password').minLength = 8;
bindForm(document.querySelector('form'), async data => {
    await api('cadastro', {nome: data.get('user'), cpf: data.get('cpf'), senha: data.get('password'), cargo: data.get('cargos')});
    flashMessage('Cadastro concluído. Logue na sua conta.');
    location.assign('login.html');
});
