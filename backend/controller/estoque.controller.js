const Estoque = require('../models/estoque')
const Produto = require('../models/produto')

const inteiroNaoNegativo = (v) => Number.isInteger(v) && v >= 0

// Se o produto já tem estoque (criado automaticamente ao cadastrar o produto),
// atualiza em vez de duplicar a linha.
const cadastrar = async (req, res) => {
    const { idProduto, localizacao } = req.body
    try {
        if (!idProduto) return res.status(400).json({ message: 'idProduto é obrigatório' })
        const produto = await Produto.findByPk(idProduto)
        if (!produto) return res.status(404).json({ message: 'Produto não encontrado' })

        const quantidadeDisponivel = Number(req.body.quantidadeDisponivel ?? 0)
        const quantidadeMinima = Number(req.body.quantidadeMinima ?? 0)
        if (!inteiroNaoNegativo(quantidadeDisponivel) || !inteiroNaoNegativo(quantidadeMinima)) {
            return res.status(400).json({ message: 'Quantidades devem ser números inteiros maiores ou iguais a zero' })
        }

        const dados = { quantidadeDisponivel, quantidadeMinima }
        if (localizacao !== undefined) dados.localizacao = localizacao

        let estoque = await Estoque.findOne({ where: { idProduto } })
        if (estoque) {
            await estoque.update(dados)
            return res.status(200).json({ message: 'Estoque atualizado (já existia para este produto)', estoque })
        }

        estoque = await Estoque.create({ idProduto, ...dados })
        res.status(201).json({ message: 'Estoque cadastrado com sucesso', estoque })
    } catch (err) {
        console.error('Erro ao cadastrar estoque:', err)
        res.status(500).json({ message: 'Erro ao cadastrar estoque' })
    }
}

const listar = async (req, res) => {
    try {
        const estoques = await Estoque.findAll()
        res.status(200).json(estoques)
    } catch (err) {
        console.error('Erro ao listar estoques:', err)
        res.status(400).json({ message: 'Erro ao listar estoques' })
    }
}

const buscarPorProduto = async (req, res) => {
    const idProduto = req.params.idProduto
    try {
        const estoque = await Estoque.findOne({ where: { idProduto } })
        if (!estoque) return res.status(404).json({ message: 'Estoque não encontrado' })
        res.status(200).json(estoque)
    } catch (err) {
        console.error('Erro ao buscar estoque:', err)
        res.status(400).json({ message: 'Erro ao buscar estoque' })
    }
}

// Atualiza quantidadeDisponivel, quantidadeMinima e/ou localizacao (o que for enviado)
const atualizarQuantidade = async (req, res) => {
    const id = req.params.id
    try {
        const estoque = await Estoque.findByPk(id)
        if (!estoque) return res.status(404).json({ message: 'Estoque não encontrado' })

        const campos = {}
        for (const c of ['quantidadeDisponivel', 'quantidadeMinima']) {
            if (req.body[c] !== undefined) {
                const n = Number(req.body[c])
                if (!inteiroNaoNegativo(n)) {
                    return res.status(400).json({ message: `${c} deve ser um inteiro maior ou igual a zero` })
                }
                campos[c] = n
            }
        }
        if (req.body.localizacao !== undefined) campos.localizacao = req.body.localizacao

        if (!Object.keys(campos).length) {
            return res.status(400).json({ message: 'Nenhum campo para atualizar' })
        }

        await estoque.update(campos)
        res.status(200).json({ message: 'Estoque atualizado com sucesso', estoque })
    } catch (err) {
        console.error('Erro ao atualizar estoque:', err)
        res.status(400).json({ message: 'Erro ao atualizar estoque' })
    }
}

module.exports = { cadastrar, listar, buscarPorProduto, atualizarQuantidade }
