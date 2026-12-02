const formLogin = document.getElementById('formLogin');
const formCadastro = document.getElementById('formCadastro');
const tabLogin = document.getElementById('tabLogin');
const tabCadastro = document.getElementById('tabCadastro');
const authMsg = document.getElementById('authMsg');

function mostrarFormulario(tipo) {
  const login = tipo === 'login';
  formLogin.classList.toggle('hidden', !login);
  formCadastro.classList.toggle('hidden', login);
  tabLogin.classList.toggle('active', login);
  tabCadastro.classList.toggle('active', !login);
  mensagem(authMsg, '');
}
tabLogin.addEventListener('click', () => mostrarFormulario('login'));
tabCadastro.addEventListener('click', () => mostrarFormulario('cadastro'));

async function entrar(email, senha) {
  const dados = await api('/login', {
    method: 'POST',
    body: JSON.stringify({ email, senha })
  });
  localStorage.setItem('token', dados.token);
  localStorage.setItem('usuario', JSON.stringify(dados.usuario));
  window.location.href = 'loja.html';
}
formLogin.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    mensagem(authMsg, 'Entrando...');
    await entrar(document.getElementById('loginEmail').value, document.getElementById('loginSenha').value);
  } catch (err) { mensagem(authMsg, err.message, true); }
});
formCadastro.addEventListener('submit', async (e) => {
  e.preventDefault();
  const usuario = {
    nome: document.getElementById('cadNome').value.trim(),
    email: document.getElementById('cadEmail').value.trim(),
    cpf: document.getElementById('cadCpf').value.trim(),
    telefone: document.getElementById('cadTelefone').value.trim(),
    dataNascimento: document.getElementById('cadNascimento').value || null,
    senha: document.getElementById('cadSenha').value,
    tipoUsuario: 'CLIENTE'
  };
  try {
    mensagem(authMsg, 'Criando sua conta...');
    await api('/usuarios', { method: 'POST', body: JSON.stringify(usuario) });
    await entrar(usuario.email, usuario.senha);
  } catch (err) { mensagem(authMsg, err.message, true); }
});
if (token()) window.location.href = 'loja.html';
