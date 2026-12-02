const API_URL = 'http://localhost:3000';

function token() { return localStorage.getItem('token'); }
function usuarioLogado() {
  try { return JSON.parse(localStorage.getItem('usuario') || 'null'); }
  catch { return null; }
}
function exigirLogin() {
  if (!token() || !usuarioLogado()) {
    window.location.href = 'index.html';
    return false;
  }
  return true;
}
async function api(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token()) headers.Authorization = `Bearer ${token()}`;

  let response;
  try {
    response = await fetch(`${API_URL}${url}`, { ...options, headers });
  } catch {
    throw new Error(`Não foi possível conectar ao servidor (${API_URL}). Verifique se o backend está rodando.`);
  }

  const texto = await response.text();
  let dados = {};
  try { dados = texto ? JSON.parse(texto) : {}; } catch { dados = { message: texto }; }

  if (!response.ok) {
    // Token expirado/inválido: volta para o login (exceto na própria tela de login)
    if (response.status === 401 && !url.startsWith('/login')) {
      sair();
    }
    const erro = new Error(dados.message || `Erro HTTP ${response.status}`);
    erro.status = response.status;
    throw erro;
  }
  return dados;
}
function sair() {
  localStorage.removeItem('token');
  localStorage.removeItem('usuario');
  localStorage.removeItem('carrinhoId');
  window.location.href = 'index.html';
}
function configurarTopo() {
  const user = usuarioLogado();
  const nome = document.getElementById('userName');
  if (nome && user) nome.textContent = `Olá, ${user.nome}`;
  const logout = document.getElementById('logout');
  if (logout) logout.addEventListener('click', sair);
}
function moeda(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
function mensagem(elemento, texto, erro = false) {
  if (!elemento) return;
  elemento.textContent = texto;
  elemento.classList.toggle('error', erro);
}
function escapar(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
// Descobre a URL da imagem de um produto, venha de onde vier:
// 1) imagem principal da tabela imagens-produto
// 2) primeira imagem da tabela
// 3) campo da própria tabela produto (img / imagem / urlImagem)
function imagemDoProduto(p) {
  if (!p) return '';
  const lista = p.imagensDoProduto || [];
  return (
    lista.find(i => i.imagemPrincipal)?.urlImagem ||
    lista[0]?.urlImagem ||
    p.img || p.imagem || p.urlImagem || ''
  );
}
// Se a imagem quebrar (URL inválida), volta para o ícone padrão
function fallbackImagem(container) {
  const img = container.querySelector('img');
  if (img) img.addEventListener('error', () => { img.parentElement.textContent = '♫'; });
}
