let catalogo = [];
async function carregarProdutos() {
  try {
    const todos = await api('/produtos');
    catalogo = todos.filter(p => p.ativo !== false); // não mostra produto desativado
    renderizarProdutos(catalogo);
  } catch (err) { mensagem(document.getElementById('lojaMsg'), err.message, true); }
}
function renderizarProdutos(lista) {
  const area = document.getElementById('produtos');
  area.innerHTML = '';
  if (!lista.length) { area.innerHTML = '<div class="empty">Nenhum produto encontrado.</div>'; return; }
  lista.forEach(p => {
    const card = document.createElement('article');
    card.className = 'product-card';
    const imagem = imagemDoProduto(p);
    card.innerHTML = `
      <div class="product-image">${imagem ? `<img src="${escapar(imagem)}" alt="${escapar(p.nomeProduto)}">` : '♫'}</div>
      <div class="product-info">
        <h3>${escapar(p.nomeProduto)}</h3>
        <p>${escapar(p.descricao || 'Produto disponível na loja.')}</p>
        <div class="price">${moeda(p.preco)}</div>
        <p class="tiny muted">${Number(p.quantidade) > 0 ? `Em estoque: ${p.quantidade}` : 'Indisponível no momento'}</p>
        <button class="btn btn-primary full" data-id="${p.codProduto}" ${Number(p.quantidade) > 0 ? '' : 'disabled'}>${Number(p.quantidade) > 0 ? 'Adicionar ao carrinho' : 'Sem estoque'}</button>
      </div>`;
    fallbackImagem(card);
    const botao = card.querySelector('button');
    botao.addEventListener('click', async () => {
      botao.disabled = true; // evita cliques duplos adicionando 2x
      await adicionar(p);
      botao.disabled = false;
    });
    area.appendChild(card);
  });
}
async function adicionar(produto) {
  const msg = document.getElementById('lojaMsg');
  try {
    const user = usuarioLogado();
    let carrinho;
    try {
      carrinho = await api(`/usuarios/${user.codUsuario}/carrinhos`);
    } catch (e) {
      if (e.status !== 404) throw e; // só cria carrinho se realmente não existe um ativo
      const criado = await api('/carrinhos', { method: 'POST', body: JSON.stringify({ idUsuario: user.codUsuario }) });
      carrinho = criado.carrinho;
    }
    localStorage.setItem('carrinhoId', carrinho.codCarrinho);
    await api('/itens-carrinho', { method: 'POST', body: JSON.stringify({
      idCarrinho: carrinho.codCarrinho, idProduto: produto.codProduto, quantidade: 1
    })});
    mensagem(msg, `${produto.nomeProduto} adicionado ao carrinho!`);
    atualizarContador();
  } catch (err) { mensagem(msg, err.message, true); }
}
async function atualizarContador() {
  try {
    const user = usuarioLogado();
    const cart = await api(`/usuarios/${user.codUsuario}/carrinhos`);
    const itens = await api(`/carrinhos/${cart.codCarrinho}/itens`);
    document.getElementById('cartCount').textContent = itens.reduce((s, i) => s + Number(i.quantidade), 0);
  } catch { document.getElementById('cartCount').textContent = '0'; }
}
document.getElementById('busca').addEventListener('input', e => {
  const termo = e.target.value.toLowerCase();
  renderizarProdutos(catalogo.filter(p => (p.nomeProduto || '').toLowerCase().includes(termo)));
});

if (exigirLogin()) {
  configurarTopo();
  carregarProdutos();
  atualizarContador();
}
