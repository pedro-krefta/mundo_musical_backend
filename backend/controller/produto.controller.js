const Produto = require('../models/produto')
const Categoria = require('../models/categoria')
const Marca = require('../models/marca')
const Fornecedor = require('../models/fornecedor')
const ImagemProduto = require('../models/imagemProduto')
const EspecificacaoProduto = require('../models/especificacaoproduto')
const Estoque = require('../models/estoque')
const Avaliacao = require('../models/avaliacao')
const conn = require('../db/conn')

// "quantidade" do produto = quantidadeDisponivel da tabela estoque.
const lerQuantidade = (v) => Math.max(0, parseInt(v, 10) || 0)

const comQuantidade = (produto, estoque) => ({
    ...produto.toJSON(),
    quantidade: estoque ? estoque.quantidadeDisponivel : 0
})

// Cria o produto E o estoque na mesma transação.
// Aceita no body: quantidade (ou quantidadeInicial), quantidadeMinima, localizacao.
const cadastrar = async (req, res) => {
    const { quantidade, quantidadeInicial, quantidadeMinima, localizacao, ...valores } = req.body
    const t = await conn.transaction()
    try {
        const produto = await Produto.create(valores, { transaction: t })

        const dadosEstoque = {
            idProduto: produto.codProduto,
            quantidadeDisponivel: lerQuantidade(quantidade ?? quantidadeInicial),
            quantidadeMinima: lerQuantidade(quantidadeMinima)
        }
        if (localizacao !== undefined) dadosEstoque.localizacao = localizacao
        const estoque = await Estoque.create(dadosEstoque, { transaction: t })

        await t.commit()
        return res.status(200).json({ message: 'produto cadastrado com sucesso', produto: comQuantidade(produto, estoque) })
    } catch (err) {
        if (!t.finished) await t.rollback()
        console.error('erro ao cadastrar', err)
        return res.status(500).json({ message: 'erro ao cadastrar produto' })
    }
}

const listar = async (req, res) => {
    try {
        const dados = await Produto.findAll({
            include: [
                { model: Categoria, as: 'categoriaDoProduto' },
                { model: Marca, as: 'marcaDoProduto' },
                { model: Fornecedor, as: 'fornecedorDoProduto' },
                { model: ImagemProduto, as: 'imagensDoProduto' }
            ]
        })
        const estoques = await Estoque.findAll()
        const porProduto = new Map(estoques.map(e => [e.idProduto, e]))
        res.status(200).json(dados.map(p => comQuantidade(p, porProduto.get(p.codProduto))))
    } catch (err) {
        res.status(400).json({ message: 'erro ao listar' })
        console.error('erro ao listar', err)
    }
}

const consultarPK = async (req, res) => {
    const id = req.params.id
    try {
        const dados = await Produto.findByPk(id, {
            include: [
                { model: ImagemProduto, as: 'imagensDoProduto' },
                { model: EspecificacaoProduto, as: 'especificacoesDoProduto' },
                { model: Estoque, as: 'estoqueDoProduto' }
            ]
        })
        if (!dados) return res.status(404).json({ message: 'Produto não encontrado' })
        res.status(200).json(comQuantidade(dados, dados.estoqueDoProduto))
    } catch (err) {
        res.status(400).json({ message: 'erro ao consultar' })
        console.error('erro ao consultar', err)
    }
}

const consultarCompleto = async (req, res) => {
    const id = req.params.id
    try {
        const dados = await Produto.findByPk(id, {
            include: [
                { model: ImagemProduto, as: 'imagensDoProduto' },
                { model: EspecificacaoProduto, as: 'especificacoesDoProduto' },
                { model: Estoque, as: 'estoqueDoProduto' },
                { model: Avaliacao, as: 'avaliacoesDoProduto' },
                { model: Categoria, as: 'categoriaDoProduto' },
                { model: Marca, as: 'marcaDoProduto' },
                { model: Fornecedor, as: 'fornecedorDoProduto' }
            ]
        })
        if (!dados) return res.status(404).json({ message: 'Produto não encontrado' })
        res.status(200).json(comQuantidade(dados, dados.estoqueDoProduto))
    } catch (err) {
        res.status(400).json({ message: 'erro ao consultar produto completo' })
        console.error('erro ao consultar produto completo', err)
    }
}

const consultarNome = async (req, res) => {
    const nome = req.params.nome
    try {
        const dados = await Produto.findOne({ where: { nomeProduto: nome } })
        if (!dados) return res.status(404).json({ message: 'Produto não encontrado' })
        res.status(200).json(dados)
    } catch (err) {
        res.status(400).json({ message: 'erro ao consultar' })
        console.error('erro ao consultar', err)
    }
}

const apagar = async (req, res) => {
    const id = req.params.id
    try {
        const dados = await Produto.findByPk(id)
        if (!dados) {
            return res.status(404).json({ message: 'produto não encontrado' })
        }
        await Produto.destroy({ where: { codProduto: id } })
        res.status(200).json({ message: 'produto excluido com sucesso' })
    } catch (err) {
        res.status(400).json({ message: 'erro ao apagar' })
        console.error('erro ao apagar', err)
    }
}

const atualizar = async (req, res) => {
    const { quantidade, quantidadeMinima, localizacao, ...valores } = req.body
    const id = req.params.id
    const t = await conn.transaction()
    try {
        let dados = await Produto.findByPk(id, { transaction: t })
        if (!dados) {
            await t.rollback()
            return res.status(404).json({ message: 'produto não encontrado' })
        }
        if (Object.keys(valores).length) {
            await Produto.update(valores, { where: { codProduto: id }, transaction: t })
        }

        // quantidade / quantidadeMinima / localizacao atualizam (ou criam) o estoque do produto
        if (quantidade !== undefined || quantidadeMinima !== undefined || localizacao !== undefined) {
            const campos = {}
            if (quantidade !== undefined) campos.quantidadeDisponivel = lerQuantidade(quantidade)
            if (quantidadeMinima !== undefined) campos.quantidadeMinima = lerQuantidade(quantidadeMinima)
            if (localizacao !== undefined) campos.localizacao = localizacao
            const estoque = await Estoque.findOne({ where: { idProduto: id }, transaction: t })
            if (estoque) await estoque.update(campos, { transaction: t })
            else await Estoque.create({ idProduto: id, quantidadeDisponivel: 0, quantidadeMinima: 0, ...campos }, { transaction: t })
        }

        await t.commit()
        dados = await Produto.findByPk(id, { include: [{ model: Estoque, as: 'estoqueDoProduto' }] })
        res.status(200).json(comQuantidade(dados, dados.estoqueDoProduto))
    } catch (err) {
        if (!t.finished) await t.rollback()
        res.status(400).json({ message: 'erro ao atualizar' })
        console.error('erro ao atualizar', err)
    }
}

module.exports = { cadastrar, listar, consultarPK, consultarNome, consultarCompleto, apagar, atualizar }
