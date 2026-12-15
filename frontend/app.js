const API_URL = 'http://localhost:3000';

// Elementos DOM
const authSection = document.getElementById('auth-section');
const dashboardSection = document.getElementById('dashboard-section');
const userInfo = document.getElementById('user-info');
const welcomeMsg = document.getElementById('welcome-msg');
const alertBox = document.getElementById('alert-box');

const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');

const lancamentoForm = document.getElementById('lancamento-form');
const tabelaLancamentos = document.getElementById('tabela-lancamentos');
const filtroMes = document.getElementById('filtro-mes');
const filtroTipo = document.getElementById('filtro-tipo');

// Inicialização
document.addEventListener('DOMContentLoaded', () => {
  // Define o mês atual como padrão no filtro
  const hoje = new Date();
  const mesAtual = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
  filtroMes.value = mesAtual;
  document.getElementById('data').valueAsDate = hoje;

  verificarAutenticacao();
});

// ==========================================
// CONTROLE DE INTERFACE E FEEDBACK
// ==========================================
function mostrarAlerta(mensagem, tipo = 'success') {
  alertBox.textContent = mensagem;
  alertBox.className = `alert ${tipo}`;
  setTimeout(() => {
    alertBox.className = 'alert hidden';
  }, 4000);
}

function formatarMoeda(valor) {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function verificarAutenticacao() {
  const token = localStorage.getItem('token');
  const usuario = JSON.parse(localStorage.getItem('usuario'));

  if (token && usuario) {
    authSection.classList.add('hidden');
    dashboardSection.classList.remove('hidden');
    userInfo.classList.remove('hidden');
    welcomeMsg.textContent = `Olá, ${usuario.nome}`;
    carregarDadosFinanceiros();
  } else {
    authSection.classList.remove('hidden');
    dashboardSection.classList.add('hidden');
    userInfo.classList.add('hidden');
  }
}

// Alternar abas Login / Cadastro
tabLogin.addEventListener('click', () => {
  tabLogin.classList.add('active');
  tabRegister.classList.remove('active');
  loginForm.classList.remove('hidden');
  registerForm.classList.add('hidden');
});

tabRegister.addEventListener('click', () => {
  tabRegister.classList.add('active');
  tabLogin.classList.remove('active');
  registerForm.classList.remove('hidden');
  loginForm.classList.add('hidden');
});

// ==========================================
// AUTENTICAÇÃO (CADASTRO, LOGIN, LOGOUT)
// ==========================================
registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const nome = document.getElementById('reg-nome').value;
  const email = document.getElementById('reg-email').value;
  const senha = document.getElementById('reg-senha').value;

  try {
    const res = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome, email, senha })
    });
    const dados = await res.json();

    if (!res.ok) throw new Error(dados.erro);

    mostrarAlerta('Cadastro realizado! Faça login para continuar.', 'success');
    registerForm.reset();
    tabLogin.click();
  } catch (err) {
    mostrarAlerta(err.message, 'error');
  }
});

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('login-email').value;
  const senha = document.getElementById('login-senha').value;

  try {
    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, senha })
    });
    const dados = await res.json();

    if (!res.ok) throw new Error(dados.erro);

    localStorage.setItem('token', dados.token);
    localStorage.setItem('usuario', JSON.stringify(dados.usuario));
    loginForm.reset();
    verificarAutenticacao();
  } catch (err) {
    mostrarAlerta(err.message, 'error');
  }
});

document.getElementById('btn-logout').addEventListener('click', () => {
  localStorage.removeItem('token');
  localStorage.removeItem('usuario');
  verificarAutenticacao();
  mostrarAlerta('Você saiu do sistema.', 'success');
});

// ==========================================
// GERENCIAMENTO FINANCEIRO
// ==========================================
function getHeadersAuth() {
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${localStorage.getItem('token')}`
  };
}

async function carregarDadosFinanceiros() {
  const mes = filtroMes.value;
  const tipo = filtroTipo.value;

  const params = new URLSearchParams();
  if (mes) params.append('mes', mes);
  if (tipo) params.append('tipo', tipo);

  try {
    // 1. Buscar lançamentos
    const resLanc = await fetch(`${API_URL}/lancamentos?${params.toString()}`, {
      headers: getHeadersAuth()
    });
    if (resLanc.status === 401 || resLanc.status === 403) {
      document.getElementById('btn-logout').click();
      return;
    }
    const lista = await resLanc.json();
    renderizarTabela(lista);

    // 2. Buscar resumo mensal
    const resResumo = await fetch(`${API_URL}/resumo?mes=${mes}`, {
      headers: getHeadersAuth()
    });
    const resumo = await resResumo.json();
    atualizarResumo(resumo);
  } catch (err) {
    mostrarAlerta('Erro ao carregar dados financeiros.', 'error');
  }
}

function atualizarResumo(resumo) {
  document.getElementById('resumo-proventos').textContent = formatarMoeda(resumo.totalProventos);
  document.getElementById('resumo-despesas').textContent = formatarMoeda(resumo.totalDespesas);
  
  const elSaldo = document.getElementById('resumo-saldo');
  const boxSaldo = document.getElementById('box-saldo');
  elSaldo.textContent = formatarMoeda(resumo.saldo);

  boxSaldo.classList.remove('positive', 'negative');
  boxSaldo.classList.add(resumo.saldo >= 0 ? 'positive' : 'negative');
}

function renderizarTabela(lista) {
  tabelaLancamentos.innerHTML = '';

  if (lista.length === 0) {
    tabelaLancamentos.innerHTML = '<tr><td colspan="6" style="text-align:center;">Nenhum lançamento encontrado.</td></tr>';
    return;
  }

  lista.forEach(item => {
    const tr = document.createElement('tr');
    const dataFormatada = item.data.split('-').reverse().join('/');
    
    tr.innerHTML = `
      <td>${dataFormatada}</td>
      <td>${item.descricao}</td>
      <td>${item.categoria}</td>
      <td><span class="badge ${item.tipo}">${item.tipo}</span></td>
      <td>${formatarMoeda(item.valor)}</td>
      <td>
        <button class="btn-edit" onclick="prepararEdicao(${item.id})">Editar</button>
        <button class="btn-delete" onclick="excluirLancamento(${item.id})">Excluir</button>
      </td>
    `;
    tabelaLancamentos.appendChild(tr);
  });
}

// Salvar (Criar ou Editar)
lancamentoForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('lancamento-id').value;
  const payload = {
    descricao: document.getElementById('descricao').value,
    tipo: document.getElementById('tipo').value,
    valor: parseFloat(document.getElementById('valor').value),
    categoria: document.getElementById('categoria').value,
    data: document.getElementById('data').value
  };

  const url = id ? `${API_URL}/lancamentos/${id}` : `${API_URL}/lancamentos`;
  const method = id ? 'PUT' : 'POST';

  try {
    const res = await fetch(url, {
      method,
      headers: getHeadersAuth(),
      body: JSON.stringify(payload)
    });
    const dados = await res.json();

    if (!res.ok) throw new Error(dados.erro);

    mostrarAlerta(id ? 'Lançamento atualizado!' : 'Lançamento registrado!', 'success');
    resetarFormularioLancamento();
    carregarDadosFinanceiros();
  } catch (err) {
    mostrarAlerta(err.message, 'error');
  }
});

async function prepararEdicao(id) {
  try {
    const res = await fetch(`${API_URL}/lancamentos/${id}`, {
      headers: getHeadersAuth()
    });
    const item = await res.json();
    if (!res.ok) throw new Error(item.erro);

    document.getElementById('lancamento-id').value = item.id;
    document.getElementById('descricao').value = item.descricao;
    document.getElementById('tipo').value = item.tipo;
    document.getElementById('valor').value = item.valor;
    document.getElementById('categoria').value = item.categoria;
    document.getElementById('data').value = item.data;

    document.getElementById('form-lancamento-titulo').textContent = 'Editar Lançamento';
    document.getElementById('btn-salvar').textContent = 'Atualizar Lançamento';
    document.getElementById('btn-cancelar-edicao').classList.remove('hidden');
  } catch (err) {
    mostrarAlerta(err.message, 'error');
  }
}

function resetarFormularioLancamento() {
  lancamentoForm.reset();
  document.getElementById('lancamento-id').value = '';
  document.getElementById('data').valueAsDate = new Date();
  document.getElementById('form-lancamento-titulo').textContent = 'Novo Lançamento';
  document.getElementById('btn-salvar').textContent = 'Salvar Lançamento';
  document.getElementById('btn-cancelar-edicao').classList.add('hidden');
}

document.getElementById('btn-cancelar-edicao').addEventListener('click', resetarFormularioLancamento);

async function excluirLancamento(id) {
  if (!confirm('Tem certeza que deseja excluir este lançamento?')) return;

  try {
    const res = await fetch(`${API_URL}/lancamentos/${id}`, {
  method: 'DELETE',
  headers: getHeadersAuth()
});
    const dados = await res.json();
    if (!res.ok) throw new Error(dados.erro);

    mostrarAlerta('Lançamento excluído com sucesso.', 'success');
    carregarDadosFinanceiros();
  } catch (err) {
    mostrarAlerta(err.message, 'error');
  }
}

// Eventos de filtro
filtroMes.addEventListener('change', carregarDadosFinanceiros);
filtroTipo.addEventListener('change', carregarDadosFinanceiros);
document.getElementById('btn-limpar-filtros').addEventListener('click', () => {
  filtroMes.value = '';
  filtroTipo.value = '';
  carregarDadosFinanceiros();
});