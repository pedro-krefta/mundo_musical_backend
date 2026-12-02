if (exigirLogin()) {
  configurarTopo();
  carregarPedidos();
}
async function carregarPedidos() {
  const area = document.getElementById('listaPedidos');
  try {
    const user = usuarioLogado();
    const pedidos = await api(`/usuarios/${user.codUsuario}/pedidos`);
    area.innerHTML = '';
    if (!pedidos.length) { area.innerHTML = '<div class="panel empty">Você ainda não fez nenhum pedido.</div>'; return; }
    pedidos.slice().reverse().forEach(p => {
      const card = document.createElement('article');
      card.className = 'order-card';
      const data = p.createdAt ? new Date(p.createdAt).toLocaleDateString('pt-BR') : '';
      card.innerHTML = `<div><strong>Pedido #${p.codPedido}</strong><p>${data ? 'Realizado em '+data+' · ' : ''}Total: ${moeda(p.valorTotal)}</p></div><span class="status">${p.statusPedido || 'PEDIDO RECEBIDO'}</span>`;
      area.appendChild(card);
    });
  } catch(err) { mensagem(document.getElementById('pedidosMsg'),err.message,true); }
}
