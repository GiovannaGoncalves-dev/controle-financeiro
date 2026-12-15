const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = 3000;
const JWT_SECRET = 'chave_secreta_super_segura_2026';

app.use(cors());
app.use(express.json());

// Bancos de dados em memória (vetores)
const usuarios = [];
const lancamentos = [];

let proximoIdUsuario = 1;
let proximoIdLancamento = 1;

// ==========================================
// MIDDLEWARE DE AUTENTICAÇÃO
// ==========================================
function autenticarToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Formato: "Bearer TOKEN"

  if (!token) {
    return res.status(401).json({ erro: 'Token de autenticação não fornecido.' });
  }

  jwt.verify(token, JWT_SECRET, (err, usuarioDecodificado) => {
    if (err) {
      return res.status(403).json({ erro: 'Token inválido ou expirado.' });
    }
    req.usuario = usuarioDecodificado; // Contém { id, email, nome }
    next();
  });
}

// ==========================================
// ROTAS DE AUTENTICAÇÃO (PÚBLICAS)
// ==========================================

// Cadastro de usuário
app.post('/auth/register', async (req, res) => {
  const { nome, email, senha } = req.body;

  if (!nome || !email || !senha) {
    return res.status(400).json({ erro: 'Nome, e-mail e senha são obrigatórios.' });
  }

  if (senha.length < 4) {
    return res.status(400).json({ erro: 'A senha deve ter pelo menos 4 caracteres.' });
  }

  const emailExistente = usuarios.find(u => u.email === email.toLowerCase().trim());
  if (emailExistente) {
    return res.status(409).json({ erro: 'Este e-mail já está cadastrado.' });
  }

  const senhaHash = await bcrypt.hash(senha, 10);

  const novoUsuario = {
    id: proximoIdUsuario++,
    nome: nome.trim(),
    email: email.toLowerCase().trim(),
    senhaHash
  };

  usuarios.push(novoUsuario);

  res.status(201).json({
    mensagem: 'Usuário cadastrado com sucesso.',
    usuario: {
      id: novoUsuario.id,
      nome: novoUsuario.nome,
      email: novoUsuario.email
    }
  });
});

// Login de usuário
app.post('/auth/login', async (req, res) => {
  const { email, senha } = req.body;

  if (!email || !senha) {
    return res.status(400).json({ erro: 'E-mail e senha são obrigatórios.' });
  }

  const usuario = usuarios.find(u => u.email === email.toLowerCase().trim());
  if (!usuario) {
    return res.status(401).json({ erro: 'Credenciais inválidas.' });
  }

  const senhaValida = await bcrypt.compare(senha, usuario.senhaHash);
  if (!senhaValida) {
    return res.status(401).json({ erro: 'Credenciais inválidas.' });
  }

  const token = jwt.sign(
    { id: usuario.id, nome: usuario.nome, email: usuario.email },
    JWT_SECRET,
    { expiresIn: '2h' }
  );

  res.json({
    mensagem: 'Login realizado com sucesso.',
    token,
    usuario: {
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email
    }
  });
});

// ==========================================
// ROTAS FINANCEIRAS (PROTEGIDAS POR JWT)
// ==========================================

// Função auxiliar de validação de lançamento
function validarDadosLancamento({ descricao, tipo, valor, categoria, data }) {
  if (!descricao || !tipo || valor === undefined || !categoria || !data) {
    return 'Todos os campos (descrição, tipo, valor, categoria, data) são obrigatórios.';
  }

  if (tipo !== 'despesa' && tipo !== 'provento') {
    return 'O tipo deve ser estritamente "despesa" ou "provento".';
  }

  const valorNumerico = Number(valor);
  if (isNaN(valorNumerico) || valorNumerico <= 0) {
    return 'O valor deve ser um número positivo maior que zero.';
  }

  return null;
}

// Criar lançamento
app.post('/lancamentos', autenticarToken, (req, res) => {
  const erroValidacao = validarDadosLancamento(req.body);
  if (erroValidacao) {
    return res.status(400).json({ erro: erroValidacao });
  }

  const { descricao, tipo, valor, categoria, data } = req.body;

  const novoLancamento = {
    id: proximoIdLancamento++,
    descricao: descricao.trim(),
    tipo,
    valor: Number(valor),
    categoria: categoria.trim(),
    data, // Formato esperado: YYYY-MM-DD
    usuarioId: req.usuario.id // Definido exclusivamente pelo backend
  };

  lancamentos.push(novoLancamento);
  res.status(201).json(novoLancamento);
});

// Listar lançamentos do usuário autenticado (com filtros opcionais: ?mes=YYYY-MM&tipo=despesa)
app.get('/lancamentos', autenticarToken, (req, res) => {
  const { mes, tipo, categoria } = req.query;

  let resultado = lancamentos.filter(l => l.usuarioId === req.usuario.id);

  if (mes) {
    resultado = resultado.filter(l => l.data.startsWith(mes));
  }

  if (tipo && (tipo === 'despesa' || tipo === 'provento')) {
    resultado = resultado.filter(l => l.tipo === tipo);
  }

  if (categoria) {
    resultado = resultado.filter(l =>
      l.categoria.toLowerCase().includes(categoria.toLowerCase())
    );
  }

  // Ordenar por data decrescente
  resultado.sort((a, b) => new Date(b.data) - new Date(a.data));

  res.json(resultado);
});

// Consultar um lançamento específico (somente se pertencer ao usuário)
app.get('/lancamentos/:id', autenticarToken, (req, res) => {
  const id = Number(req.params.id);
  const lancamento = lancamentos.find(
    l => l.id === id && l.usuarioId === req.usuario.id
  );

  if (!lancamento) {
    return res.status(404).json({ erro: 'Lançamento não encontrado.' });
  }

  res.json(lancamento);
});

// Editar lançamento (somente se pertencer ao usuário)
app.put('/lancamentos/:id', autenticarToken, (req, res) => {
  const id = Number(req.params.id);
  const index = lancamentos.findIndex(
    l => l.id === id && l.usuarioId === req.usuario.id
  );

  if (index === -1) {
    return res.status(404).json({ erro: 'Lançamento não encontrado ou acesso negado.' });
  }

  const erroValidacao = validarDadosLancamento(req.body);
  if (erroValidacao) {
    return res.status(400).json({ erro: erroValidacao });
  }

  const { descricao, tipo, valor, categoria, data } = req.body;

  lancamentos[index] = {
    ...lancamentos[index],
    descricao: descricao.trim(),
    tipo,
    valor: Number(valor),
    categoria: categoria.trim(),
    data
  };

  res.json(lancamentos[index]);
});

// Excluir lançamento (somente se pertencer ao usuário)
app.delete('/lancamentos/:id', autenticarToken, (req, res) => {
  const id = Number(req.params.id);
  const index = lancamentos.findIndex(
    l => l.id === id && l.usuarioId === req.usuario.id
  );

  if (index === -1) {
    return res.status(404).json({ erro: 'Lançamento não encontrado ou acesso negado.' });
  }

  lancamentos.splice(index, 1);
  res.json({ mensagem: 'Lançamento excluído com sucesso.' });
});

// Resumo mensal do usuário autenticado (?mes=YYYY-MM)
app.get('/resumo', autenticarToken, (req, res) => {
  const { mes } = req.query;

  let meusLancamentos = lancamentos.filter(l => l.usuarioId === req.usuario.id);

  if (mes) {
    meusLancamentos = meusLancamentos.filter(l => l.data.startsWith(mes));
  }

  const totalProventos = meusLancamentos
    .filter(l => l.tipo === 'provento')
    .reduce((acc, item) => acc + item.valor, 0);

  const totalDespesas = meusLancamentos
    .filter(l => l.tipo === 'despesa')
    .reduce((acc, item) => acc + item.valor, 0);

  const saldo = totalProventos - totalDespesas;

  res.json({
    mes: mes || 'Todos os períodos',
    totalProventos,
    totalDespesas,
    saldo
  });
});

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});